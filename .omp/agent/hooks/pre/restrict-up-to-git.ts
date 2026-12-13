import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ExtensionAPI } from '@oh-my-pi/pi-coding-agent';

function findGitRoot(startDir: string): string | null {
	let current = path.resolve(startDir);
	while (true) {
		if (fs.existsSync(path.join(current, '.git'))) {
			return current;
		}
		const parent = path.dirname(current);
		if (parent === current) return null;
		current = parent;
	}
}

function isPathAllowed(rawPath: string, cwd: string): { allowed: boolean; reason?: string } {
	// Expand leading ~ to the user's home directory
	let expanded = rawPath === '~' || rawPath.startsWith('~/') ? path.join(os.homedir(), rawPath.slice(1)) : rawPath;
	expanded = rawPath === '$HOME' ? rawPath.replace('$HOME', os.homedir()) : rawPath;

	const resolvedTarget = path.resolve(cwd, expanded);
	const gitRoot = findGitRoot(cwd);
	if (!gitRoot) {
		return { allowed: false, reason: 'No parent .git repository found.' };
	}

	// 1. Block paths outside the .git repository root
	const relativeToRoot = path.relative(gitRoot, resolvedTarget);
	if (relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) {
		return {
			allowed: false,
			reason: `Access denied: "${rawPath}" resolves outside the repository root (${gitRoot}).`,
		};
	}

	return { allowed: true };
}
const HOME = os.homedir();
const lit = (s: string) => JSON.stringify(s);
const unq = (s: string) => s.slice(1, -1);

const LIT = /(?:"[^"\\\n]*"|'[^'\\\n]*'|`[^`\\\n]*`)/.source; // simple string literal
const LIT_G = new RegExp(LIT, 'g');
const TOKEN_RE = /"([^"]*)"|'([^']*)'|`([^']*)`|[^\s"'`]+/g;
const WRAP_RE = /[([{,;=]+|[)\]},;]+/g; // leading/trailing junk
const HOME_EXPRS = [
	/\bos\.homedir\(\)/g, //                                     node
	/\bprocess\.env\.HOME\b/g,
	/\bprocess\.env\[\s*["']HOME["']\s*\]/g,
	/\b(?:Deno|Bun)\.env(?:\.get\(\s*["']HOME["']\s*\)|\.HOME\b)/g,
	/\b(?:pathlib\.)?Path\.home\(\)/g, //                        python
	/\bos\.path\.expanduser\(\s*(["'])~\1\s*\)/g,
	/\bos\.environ\[\s*["']HOME["']\s*\]/g,
	/\bos\.environ\.get\(\s*["']HOME["'][^)]*\)/g,
	/\bos\.getenv\(\s*["']HOME["'][^)]*\)/g,
];

/** Best-effort: turn homedir expressions + trivial joins into plain string literals. */
function resolveHome(code: string): string {
	for (const re of HOME_EXPRS) code = code.replace(re, lit(HOME));

	let prev: string;
	do {
		prev = code;

		// path.join("a", "b"), os.path.join("a", "b")
		code = code.replace(/\b(?:path(?:\.posix)?|os\.path|posixpath)\.join\(([^()]*)\)/g, (m, args: string) => {
			const parts = args.match(LIT_G) ?? [];
			const rest = args.replace(LIT_G, '').replace(/[\s,]/g, '');
			return parts.length && !rest ? lit(path.posix.join(...parts.map(unq))) : m;
		});

		// Path("/x")  ->  "/x"
		code = code.replace(new RegExp(String.raw`\b(?:pathlib\.)?(?:Pure)?Path\(\s*(${LIT})\s*\)`, 'g'), '$1');

		// "a" / "b"  (pathlib)
		code = code.replace(new RegExp(`(${LIT})\\s*/\\s*(${LIT})`, 'g'), (_, a, b) => lit(path.posix.join(unq(a), unq(b))));

		// "a" + "b"
		code = code.replace(new RegExp(`(${LIT})\\s*\\+\\s*(${LIT})`, 'g'), (_, a, b) => lit(unq(a) + unq(b)));

		// `${"a"}/b`  -> `a/b`   (template literal interpolation)
		code = code.replace(new RegExp(String.raw`\$\{\s*(${LIT})\s*\}`, 'g'), (_, a) => unq(a));
	} while (code !== prev);

	return code;
}
function expand(p: string): string {
	p = p.replace('$HOME', '~');
	p = p.replace('HOME', '~');
	p = p.replace('os.homedir()', os.homedir());
	return p === '~' || p.startsWith('~/') ? path.join(os.homedir(), p.slice(1)) : p;
}
const GLOB_RE = /[*?]/;
const MAX_MATCHES = 200;

/** Existing paths matching `p`: the path itself, or its glob matches. */
function resolvePath(p: string, expandGlobs = true): string[] {
	if (!p) return [];
	if (fs.existsSync(p)) return [p]; // literal path, even if the name contains * or ?

	// only absolute globs: a relative `*.ts` would silently match the cwd,
	// and `?` is common in URLs and regexes
	if (!GLOB_RE.test(p) || !path.isAbsolute(p)) return [];

	if (expandGlobs) {
		try {
			return fs.globSync(p).slice(0, MAX_MATCHES); // Node 22+
		} catch {
			return [];
		}
	}

	// pattern mode: keep the pattern itself if its static prefix exists
	const segs = p.split('/');
	const i = segs.findIndex((s) => GLOB_RE.test(s));
	const base = segs.slice(0, i).join('/') || '/';
	return fs.existsSync(base) ? [p] : [];
}
function filterPaths(cmd: string, depth = 0): string[] {
	const found = new Set<string>();
	cmd = resolveHome(cmd);

	for (const match of cmd.matchAll(TOKEN_RE)) {
		const quoted = match[1] ?? match[2];
		const raw = quoted ?? match[0];

		if (quoted !== undefined && depth < 5 && /[\s"'`()]/.test(quoted)) {
			for (const p of filterPaths(quoted, depth + 1)) found.add(p);
		}

		for (const candidate of [raw, raw.replace(WRAP_RE, '')]) {
			const hits = resolvePath(expand(candidate));
			if (hits.length) {
				for (const h of hits) found.add(h);
				break;
			}
		}
	}
	return [...found];
}

export default function guardGitRepoFolders(pi: ExtensionAPI): void {
	pi.on('tool_call', async (event, ctx) => {
		const input: any = event.input ?? {};
		// 1. Check standard file/directory tool inputs
		const pathKeys = ['path', 'file_path', 'filePath', 'directory', 'dir', 'target'];
		for (const key of pathKeys) {
			const val = input[key];
			if (typeof val === 'string') {
				const check = isPathAllowed(val, ctx.cwd);
				if (!check.allowed) return { block: true, reason: check.reason };
			}
		}

		if (Array.isArray(input.paths)) {
			for (const p of input.paths) {
				if (typeof p === 'string') {
					const check = isPathAllowed(p, ctx.cwd);
					if (!check.allowed) return { block: true, reason: check.reason };
				}
			}
		}

		// 2. Check bash commands
		if (event.toolName === 'bash' && typeof input.command === 'string') {
			const pathCandidates = filterPaths(input.command);

			for (const candidate of pathCandidates) {
				const check = isPathAllowed(candidate, ctx.cwd);
				if (!check.allowed) {
					return { block: true, reason: check.reason };
				}
			}
		}

		if (event.toolName === 'eval' && typeof input.code === 'string') {
			const pathCandidates = filterPaths(input.code);

			for (const candidate of pathCandidates) {
				const check = isPathAllowed(candidate, ctx.cwd);
				if (!check.allowed) {
					return { block: true, reason: check.reason };
				}
			}
		}
	});
}
