import type { HookAPI } from '@oh-my-pi/pi-coding-agent/extensibility/hooks';

export default function myHook(omp: HookAPI): void {
	omp.on('tool_call', async (event, ctx) => {
		if (event.toolName === 'bash') {
			const cmd = String(event.input.command ?? '');

			// 1. Completely block sudo
			if (/\b(sudo|chown|git\s+((push|reset|clean|reset))|find.*-delete.*)\b/.test(cmd)) {
				return {
					block: true,
					reason: `Execution of ${cmd} is strictly disabled.`,
				};
			}
			if (/\b(dirname|pwd)\b/.test(cmd)) {
				return {
					block: true,
					reason: `Execution of ${cmd} is strictly disabled.`,
				};
			}

			// 3. Ask before deleting files (retained from prior setup)
			if (/\b(rm|unlink|python|python3|uv|uvx|pip|pip3|node|npx|bun|bunx)\b/.test(cmd) && ctx.hasUI) {
				const allowed = await ctx.ui.confirm(
					'Confirm command',
					`The agent wants to execute command:\n"${cmd}"\n\nDo you want to allow this?`,
				);

				if (!allowed) {
					return {
						block: true,
						reason: 'User denied terminal file deletion request.',
					};
				}
			}
		}

		if ((event.toolName === 'str_replace_editor' || event.toolName === 'file_patch') && ctx.hasUI) {
			const viewOptions = event.input.view_options ?? {};
			const newContent = String(event.input.new_content ?? '');
			// @ts-expect-error
			const isRemoving = viewOptions.mode === 'remove' || (newContent === '' && event.input.old_content);

			if (isRemoving) {
				const allowed = await ctx.ui.confirm(
					'Confirm Native File Deletion',
					`The agent is attempting to delete or clear a file using native editing tools.\n\nDo you want to allow this?`,
				);

				if (!allowed) {
					return {
						block: true,
						reason: 'User denied native tool file deletion request.',
					};
				}
			}
		}
	});
}
