// SPDX-License-Identifier: MIT

import type ViewPosition from '../view/position.js';
import type ViewSelection from '../view/selection.js';

const PROBE_STORAGE_KEY = 'editor-clone:input-probes';
const MAX_PROBE_BUFFER = 200;

export interface DomCaretSnapshot {
	readonly anchorNode: string;
	readonly anchorOffset: number;
	readonly focusNode: string;
	readonly focusOffset: number;
	readonly isCollapsed: boolean;
}

export interface ViewCaretSnapshot {
	readonly parent: string;
	readonly offset: number;
	readonly collapsed: boolean;
	readonly anchorParent?: string;
	readonly anchorOffset?: number;
	readonly focusParent?: string;
	readonly focusOffset?: number;
	readonly startParent?: string;
	readonly startOffset?: number;
	readonly endParent?: string;
	readonly endOffset?: number;
}

export interface InputProbeEntry {
	readonly seq: number;
	readonly t: number;
	readonly tag: string;
	readonly data: Record<string, unknown>;
}

type ProbeListener = (entry: InputProbeEntry) => void;

let enabled = false;
let seq = 0;
const buffer: InputProbeEntry[] = [];
const listeners = new Set<ProbeListener>();

function isNodeRuntime(): boolean {
	const processLike = (globalThis as typeof globalThis & { process?: { versions?: { node?: string } } }).process;
	return typeof processLike?.versions?.node === 'string';
}

function getBrowserLocalStorage(): Storage | null {
	if (isNodeRuntime()) return null;
	if (typeof window === 'undefined') return null;
	try {
		return window.localStorage ?? null;
	} catch {
		return null;
	}
}

function readInitialEnabled(): boolean {
	if (typeof globalThis === 'undefined') return false;
	const win = globalThis as typeof globalThis & { __EDITOR_CLONE_INPUT_PROBES__?: boolean };
	if (win.__EDITOR_CLONE_INPUT_PROBES__ === true) return true;
	try {
		return getBrowserLocalStorage()?.getItem(PROBE_STORAGE_KEY) === '1';
	} catch {
		return false;
	}
}

enabled = readInitialEnabled();

export function isInputProbesEnabled(): boolean {
	return enabled;
}

export function enableInputProbes(persist = true): void {
	enabled = true;
	if (persist && typeof globalThis !== 'undefined') {
		try {
			getBrowserLocalStorage()?.setItem(PROBE_STORAGE_KEY, '1');
		} catch {
			// ignore quota / private mode
		}
	}
	(globalThis as typeof globalThis & { __EDITOR_CLONE_INPUT_PROBES__?: boolean }).__EDITOR_CLONE_INPUT_PROBES__ = true;
}

export function disableInputProbes(persist = true): void {
	enabled = false;
	if (persist && typeof globalThis !== 'undefined') {
		try {
			getBrowserLocalStorage()?.removeItem(PROBE_STORAGE_KEY);
		} catch {
			// ignore
		}
	}
	(globalThis as typeof globalThis & { __EDITOR_CLONE_INPUT_PROBES__?: boolean }).__EDITOR_CLONE_INPUT_PROBES__ = false;
}

export function clearInputProbes(): void {
	buffer.length = 0;
	seq = 0;
}

export function getInputProbeBuffer(): readonly InputProbeEntry[] {
	return buffer;
}

export function onInputProbe(listener: ProbeListener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function inputProbe(tag: string, data: Record<string, unknown> = {}): void {
	if (!enabled) return;

	const entry: InputProbeEntry = {
		seq: ++seq,
		t: typeof performance !== 'undefined' ? performance.now() : Date.now(),
		tag,
		data,
	};

	buffer.push(entry);
	if (buffer.length > MAX_PROBE_BUFFER) {
		buffer.shift();
	}

	console.log(`[editor-probe #${entry.seq}] ${tag}`, data);

	for (const listener of listeners) {
		listener(entry);
	}
}

export function describeDomNode(node: globalThis.Node | null): string {
	if (!node) return 'null';
	if (node.nodeType === 3) {
		const text = (node as globalThis.Text).data;
		const preview = text.length > 12 ? `${text.slice(0, 12)}…` : text;
		return `#text("${preview}")`;
	}
	if (node.nodeType === 1) {
		return (node as globalThis.Element).tagName.toLowerCase();
	}
	return `node(${node.nodeType})`;
}

export function readDomCaretSnapshot(): DomCaretSnapshot | null {
	if (typeof window === 'undefined') return null;
	const sel = window.getSelection();
	if (!sel?.anchorNode || !sel.focusNode) return null;
	return {
		anchorNode: describeDomNode(sel.anchorNode),
		anchorOffset: sel.anchorOffset,
		focusNode: describeDomNode(sel.focusNode),
		focusOffset: sel.focusOffset,
		isCollapsed: sel.isCollapsed,
	};
}

export function readTargetRangeSnapshot(event: InputEvent): DomCaretSnapshot | null {
	if (typeof event.getTargetRanges !== 'function') return null;
	const range = event.getTargetRanges()[0];
	if (!range) return null;
	return {
		anchorNode: describeDomNode(range.startContainer),
		anchorOffset: range.startOffset,
		focusNode: describeDomNode(range.endContainer),
		focusOffset: range.endOffset,
		isCollapsed: range.collapsed,
	};
}

export function describeViewPosition(position: ViewPosition | null | undefined): ViewCaretSnapshot | null {
	if (!position) return null;
	const parent = position.parent;
	const parentName = parent && 'name' in parent && typeof parent.name === 'string' ? parent.name : 'unknown';
	return {
		parent: parentName,
		offset: position.offset,
		collapsed: true,
	};
}

export function describeViewSelection(selection: ViewSelection | null | undefined): ViewCaretSnapshot | null {
	if (!selection?.focus) return null;
	const anchor = selection.anchor;
	const focus = selection.focus;
	const start = selection.getFirstPosition();
	const end = selection.getLastPosition();
	return {
		parent: viewPositionParentName(focus),
		offset: focus.offset,
		collapsed: selection.isCollapsed,
		anchorParent: viewPositionParentName(anchor),
		anchorOffset: anchor?.offset,
		focusParent: viewPositionParentName(focus),
		focusOffset: focus.offset,
		startParent: viewPositionParentName(start),
		startOffset: start?.offset,
		endParent: viewPositionParentName(end),
		endOffset: end?.offset,
	};
}

function viewPositionParentName(position: ViewPosition | null | undefined): string {
	if (!position) return 'unknown';
	const parent = position.parent;
	return parent && 'name' in parent && typeof parent.name === 'string' ? parent.name : 'unknown';
}
