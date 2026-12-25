/**
 * CWD Guard Extension
 *
 * Blocks agent `bash` calls that use `cd`/`pushd`/`popd` or name a path outside the CWD.
 * Absolute paths inside the CWD are first rewritten to relative ones (`<cwd>/a` -> `a`).
 *
 * This is a static check against mistakes, not a sandbox: paths built at runtime
 * (inside scripts, `python -c`, heredocs fed to a shell) aren't seen.
 */

import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { type ExtensionAPI, isToolCallEventType } from '@earendil-works/pi-coding-agent';

const ALLOWED = /^\/dev\/(null|stdin|stdout|stderr|fd\/\d+)$/;
/** Commands where a bare `/` is a delimiter. */
const DELIMITED = /^(tr|cut|sort|awk|paste)$/;

/** Resolve symlinks of the longest existing part of a path. */
function real(path: string): string {
	try {
		return realpathSync(path);
	} catch {
		const parent = dirname(path);
		return parent === path ? path : join(real(parent), basename(path));
	}
}

function isOutside(text: string, cwd: string): boolean {
	const expanded = text
		.replace(/\$(?:\{(\w+)\}|(\w+))/g, (match, braced?: string, bare?: string) => {
			const name = (braced ?? bare)!;
			return (name === 'PWD' ? cwd : process.env[name]) ?? match;
		})
		.replace(/^~(?=\/|$)/, homedir());
	// `~user` is someone's home.
	if (/^~[a-z_]/i.test(expanded)) return true;

	const path = resolve(cwd, expanded);
	if (ALLOWED.test(path)) return false;
	const target = real(path);
	const root = real(cwd);
	if (target === root || target.startsWith(root + sep)) return false;
	// Skip lookalikes such as `sed '/foo/d'`: their top-level directory doesn't exist.
	return existsSync(`/${path.split(sep)[1]}`);
}

/** Cut the CWD out of absolute paths: `<cwd>/a` -> `a`, bare `<cwd>` -> `.`. */
export function relativize(command: string, cwd: string): string {
	const root = cwd.replace(/\/+$/, '');
	if (!root) return command;
	const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	// Whole path prefixes only: not `/x<cwd>/a`, `<cwd>-old` or `<cwd>2`.
	const start = `(?<![\\w.\\-/])${escaped}`;
	return command.replace(new RegExp(`${start}/+(?=[^\\s'"\`;&|()<>])`, 'g'), '').replace(new RegExp(`${start}/*(?![\\w.\\-])`, 'g'), '.');
}

interface Word {
	text: string;
	/** Needs shell expansion. */
	dynamic: boolean;
}

/** Split a command into simple commands. */
function lex(input: string): Word[][] {
	// Drop heredoc bodies, keeping the rest of the opening line.
	const command = input.replace(/(?<!<)<<(?!<)-?[ \t]*(['"]?)([A-Za-z_]\w*)\1([^\n]*)\n[\s\S]*?(\n[ \t]*\2(?=\n|$)|$)/g, '<$3');
	let segment: Word[] = [];
	const segments = [segment];
	let word: Word | undefined;
	let quote = '';

	const add = (text: string, dynamic = false) => {
		word ??= { text: '', dynamic: false };
		word.text += text;
		word.dynamic ||= dynamic;
	};
	const endWord = () => {
		if (word) segment.push(word);
		word = undefined;
	};

	for (let i = 0; i < command.length; i++) {
		const c = command[i];
		const next = command[i + 1] ?? '';
		if (quote === "'") {
			if (c === quote) quote = '';
			else add(c);
		} else if (c === '\\') {
			i++;
			if (next === '\n') continue;
			add(quote && !'$`"\\'.includes(next) ? c + next : next);
		} else if (quote) {
			if (c === quote) quote = '';
			else add(c, c === '$' || c === '`');
		} else if (c === "'" || c === '"') {
			quote = c;
			add('');
		} else if (c === '#' && !word) {
			while (i + 1 < command.length && command[i + 1] !== '\n') i++;
		} else if (c === ' ' || c === '\t') {
			endWord();
		} else if (';&|\n()`<>'.includes(c)) {
			endWord();
			if (c !== '<' && c !== '>') {
				segment = [];
				segments.push(segment);
			}
		} else {
			add(c, '$*?[{'.includes(c) || (c === '~' && !word));
		}
	}
	endWord();
	return segments;
}

/** Words that may precede the real command: keywords, wrappers, their flags and assignments. */
const isPrefix = (text: string) =>
	/^(-.*|\w+=.*|\d+|\{\}|if|then|else|elif|while|until|do|!|\{)$/.test(text) ||
	/^(sudo|command|env|time|nice|xargs)$/.test(basename(text));

/** Why a command must be blocked, or undefined. */
export function check(command: string, cwd: string): string | undefined {
	// In arithmetic `/` divides.
	for (const words of lex(command.replace(/\$?\(\([^()`]*\)\)/g, '0'))) {
		const headWord = words.find((w) => !isPrefix(w.text) && !/^(builtin|eval)$/.test(w.text));
		const head = headWord?.text ?? '';
		if (/^(cd|pushd|popd)$/.test(head)) return `\`${head}\` is not allowed. Use paths relative to the CWD (${cwd}).`;
		// Not only the head: `timeout 1 sh -c`, `find -exec sh -c`.
		const shell = words.findIndex((w) => /^(eval|(ba|z|da)?sh)$/.test(basename(w.text)));
		// Printing a variable is harmless unless the output can be used as a path.
		const printsOnly = head === 'echo' && !/[|>`]|\$\(/.test(command);

		for (const [i, word] of words.entries()) {
			const { text, dynamic } = word;
			// Scripts passed to a shell, and substitutions inside double quotes.
			const isScript = shell >= 0 && i > shell && /\s/.test(text);
			if (text !== command && (isScript || (dynamic && /\$\(|`/.test(text)))) {
				const reason = check(text, cwd);
				if (reason) return reason;
			}
			// Running a linked executable inside the CWD (`.venv/bin/python`) is fine.
			if (word === headWord && resolve(cwd, text).startsWith(cwd + sep)) continue;
			if (printsOnly && /^\$(\w+|\{\w+\})$/.test(text)) continue;
			// The word itself, or the value of `name=value`, `--flag=value`, `-Ivalue`, `@file`, `file://`.
			const path = text.replace(/^(-[a-z]|[^/=]*=)/i, '').replace(/^(@|file:\/\/)/, '');
			if (path === '/' && DELIMITED.test(head)) continue;
			if (isOutside(path, cwd)) return `\`${path}\` is outside the CWD (${cwd}). Only access paths inside it.`;
		}
	}
}

export default function cwdGuard(pi: ExtensionAPI): void {
	pi.on('tool_call', (event, ctx) => {
		if (!isToolCallEventType('bash', event)) return;
		event.input.command = relativize(event.input.command, ctx.cwd);
		const reason = check(event.input.command, ctx.cwd);
		if (reason) return { block: true, reason };
	});
}
