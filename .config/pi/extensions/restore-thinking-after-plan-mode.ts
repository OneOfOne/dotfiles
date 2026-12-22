/**
 * Restore the configured default thinking level after plan mode exits.
 *
 * @narumitw/pi-plan-mode applies its own thinking level (pi-plan-mode.json
 * `thinkingLevel`) while plan mode is on and restores the *previous* level on
 * exit. This extension instead restores the session default
 * (`modelThinkingLevels[provider/modelId]`, else `defaultThinkingLevel`) once
 * the plan-mode-state entry flips back to disabled.
 *
 * Plan mode has no public exit event, so state is re-checked at session start
 * and at every agent boundary (turn start/end).
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const STATE_ENTRY_TYPE = "plan-mode-state";

function planModeEnabled(ctx: ExtensionContext): boolean {
	const entries = ctx.sessionManager.getEntries() as {
		type: string;
		customType?: string;
		data?: { enabled?: boolean };
	}[];
	for (let i = entries.length - 1; i >= 0; i--) {
		const entry = entries[i];
		if (entry.type === "custom" && entry.customType === STATE_ENTRY_TYPE) {
			return entry.data?.enabled === true;
		}
	}
	return false;
}

function defaultThinkingLevel(pi: ExtensionAPI, ctx: ExtensionContext): string {
	const settings = pi.getSettings() as {
		defaultThinkingLevel?: string;
		modelThinkingLevels?: Record<string, string>;
	};
	const model = ctx.model;
	if (model) {
		const perModel = settings.modelThinkingLevels?.[`${model.provider}/${model.id}`];
		if (perModel) return perModel;
	}
	return settings.defaultThinkingLevel ?? "medium";
}

export default function restoreThinkingAfterPlanMode(pi: ExtensionAPI): void {
	let wasInPlanMode = false;

	const check = (ctx: ExtensionContext): void => {
		const enabled = planModeEnabled(ctx);
		if (wasInPlanMode && !enabled) {
			const level = defaultThinkingLevel(pi, ctx);
			if (pi.getThinkingLevel() !== level) pi.setThinkingLevel(level as Parameters<typeof pi.setThinkingLevel>[0]);
		}
		wasInPlanMode = enabled;
	};

	pi.on("session_start", (_event, ctx) => {
		wasInPlanMode = planModeEnabled(ctx);
	});

	pi.on("before_agent_start", (_event, ctx) => check(ctx));
	pi.on("agent_end", (_event, ctx) => check(ctx));
}