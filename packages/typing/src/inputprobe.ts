// SPDX-License-Identifier: MIT

export interface TypingInputProbeSink {
	isEnabled(): boolean;
	record(tag: string, data: Record<string, unknown>): void;
}

const GLOBAL_PROBE_KEY = '__EDITOR_CLONE_INPUT_PROBES__';

let sink: TypingInputProbeSink = {
	isEnabled: () => Boolean((globalThis as Record<string, unknown>)[GLOBAL_PROBE_KEY]),
	record(tag, data) {
		console.log(`[editor-probe] ${tag}`, data);
	},
};

/**
 * Installs an optional probe sink for apps that already have a central debug
 * buffer.  The typing package deliberately does not import engine.debug so it
 * can be bundled independently from the engine debug namespace.
 */
export function setTypingInputProbeSink(next: TypingInputProbeSink): void {
	sink = next;
}

export function resetTypingInputProbeSink(): void {
	sink = {
		isEnabled: () => Boolean((globalThis as Record<string, unknown>)[GLOBAL_PROBE_KEY]),
		record(tag, data) {
			console.log(`[editor-probe] ${tag}`, data);
		},
	};
}

export function isTypingInputProbesEnabled(): boolean {
	return sink.isEnabled();
}

export function typingInputProbe(tag: string, data: Record<string, unknown> = {}): void {
	if (!sink.isEnabled()) return;
	sink.record(tag, data);
}
