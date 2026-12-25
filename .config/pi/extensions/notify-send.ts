/**
 * Notify-send Extension
 *
 * Sends a desktop notification via `notify-send` when:
 * 1. The agent asks a question — a blocking UI prompt (`ui_prompt_start`,
 *    e.g. `ask_user_question`, confirm/input dialogs) opened while the agent is
 *    running, so Pi is waiting for the user. Prompts you open yourself from a
 *    command while idle are ignored.
 * 2. The agent is done working — `agent_settled`, i.e. the run fully settled
 *    (no retries, compaction retries, or queued follow-ups pending). Not
 *    `agent_end`, which can fire mid-retry. Aborted runs (Esc) are silent.
 *
 * Summary is `[Pi] Question` / `[Pi] Done` / `[Pi] Error`; body is the prompt
 * title, the agent's last message, or the error message. Bodies are collapsed
 * to one line, truncated, and markup-escaped (daemons parse the body as markup).
 */

import { spawn } from 'node:child_process';
import type { AssistantMessage } from '@earendil-works/pi-ai';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

const MAX_BODY_LENGTH = 200;

function notify(summary: string, body: string): void {
	try {
		// `--` so a body starting with `-` isn't parsed as an option.
		const child = spawn(
			'notify-send',
			['-a', 'pi', '-h', 'string:sound-name:dialog-warning', '-t', '10000', '-i', 'dialog-information', '--', summary, body],
			{
				detached: true,
				stdio: 'ignore',
			},
		);
		child.on('error', () => {}); // notify-send missing / no D-Bus session
		child.unref();
	} catch {
		// Never let a notification failure break the agent.
	}
}

/** Collapse to one truncated line, then escape markup (after truncating so an entity is never cut). */
function toBody(text: string): string {
	const collapsed = text.replace(/\s+/g, ' ').trim();
	const truncated = collapsed.length > MAX_BODY_LENGTH ? `${collapsed.slice(0, MAX_BODY_LENGTH - 1)}…` : collapsed;
	return truncated.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function textOf(message: AssistantMessage | undefined): string {
	return message?.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n') ?? '';
}

export default function notifySend(pi: ExtensionAPI): void {
	let lastAssistant: AssistantMessage | undefined;

	pi.on('agent_start', () => {
		lastAssistant = undefined;
	});

	pi.on('message_end', (event) => {
		if (event.message.role === 'assistant') lastAssistant = event.message;
	});

	pi.on('ui_prompt_start', (event, ctx) => {
		if (ctx.isIdle()) return; // user-initiated prompt, not the agent asking
		notify('[Pi] Question', toBody(event.title ?? '') || `Agent is waiting for your input (${event.kind})`);
	});

	pi.on('agent_settled', (event) => {
		if (event.aborted) return;
		const message = lastAssistant;
		if (message?.stopReason === 'error') {
			notify('[Pi] Error', toBody(message.errorMessage ?? '') || 'Agent run failed');
			return;
		}
		notify('[Pi] Done', toBody(textOf(message)) || 'Ready for input');
	});
}
