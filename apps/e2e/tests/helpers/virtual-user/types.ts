// SPDX-License-Identifier: MIT

export type UserFocus = 'editor' | 'toolbar' | 'dialog' | 'outside';
export type UserSelectionKind = 'caret' | 'range' | 'crossBlock' | 'tableCells' | 'none';

export interface UserBlockSnapshot {
	readonly index: number;
	readonly type: string;
	readonly textLength: number;
}

export interface UserState {
	readonly focus: UserFocus;
	readonly selection: UserSelectionKind;
	readonly blocks: readonly UserBlockSnapshot[];
	readonly canUndo: boolean;
	readonly canRedo: boolean;
	readonly hasTable: boolean;
	readonly hasWidget: boolean;
	readonly dialogOpen: boolean;
	/** True when inline formatting commands (bold/italic) are enabled for the current selection. */
	readonly canFormatInline: boolean;
	/** True when the link command is enabled for the current selection. */
	readonly canOpenLink: boolean;
}

export interface ActionContext {
	meta: Record<string, unknown>;
}

export interface UserAction {
	readonly name: string;
	readonly weight: number;
	canRun(state: UserState): boolean;
	describe(state: UserState): string;
	run(
		page: import('@playwright/test').Page,
		state: UserState,
		rng: import('./random.js').RandomFn,
		context?: ActionContext,
	): Promise<void>;
}

export interface ActionTraceEntry {
	readonly step: number;
	readonly name: string;
	readonly description: string;
	readonly stateBefore: UserState;
}

export class VirtualUserFailureError extends Error {
	constructor(
		readonly seed: number,
		readonly trace: readonly ActionTraceEntry[],
		readonly failedStep: number,
		cause: unknown,
	) {
		const recent = trace.slice(Math.max(0, trace.length - 12));
		super(
			`Virtual user failed at step ${failedStep} (seed=${seed}). Recent trace:\n${recent
				.map(entry => `#${entry.step} ${entry.name}: ${entry.description}`)
				.join('\n')}\n\nCause: ${String((cause as { message?: unknown })?.message ?? cause)}`,
		);
		this.name = 'VirtualUserFailureError';
	}
}
