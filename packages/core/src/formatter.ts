// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import type Editor from './editor.js';

export type FormatChangedSource = 'initial' | 'selection' | 'data' | 'command';
export type FormatChangedUnsubscribe = () => void;

export interface FormatChangedOptions {
	/** Emit the current state synchronously when the listener is registered. */
	readonly emitInitial?: boolean;
}

export interface FormatChangedEvent {
	readonly editor: Editor;
	readonly name: string;
	readonly state: boolean;
	readonly value: unknown;
	readonly source: FormatChangedSource;
	readonly selection: model.Selection;
	readonly rangeCount: number;
	readonly isCollapsed: boolean;
	/**
	 * True when the observed change batch included a first selection range that
	 * started directly in its document root. This is the model equivalent of a
	 * DOM range whose container is the editable body.
	 */
	readonly rangeStartsInRoot: boolean;
	/**
	 * True when the observed change batch included a last selection range that
	 * ended directly in its document root. This remains observable even when a
	 * formatting command subsequently moves the caret into the final block.
	 */
	readonly rangeEndsInRoot: boolean;
}

export type FormatChangedCallback = (state: boolean, event: FormatChangedEvent) => void;
export type FormatChangesCallback = (event: FormatChangedEvent) => void;

interface FormatState {
	readonly state: boolean;
	readonly value: unknown;
}

interface FormatSubscription {
	readonly names: readonly string[];
	readonly callback: FormatChangesCallback;
	readonly previous: Map<string, FormatState>;
	active: boolean;
}

/**
 * Observes effective formatting across model data and selection changes.
 *
 * `formatChanged()` is a compatibility-friendly single-format facade while
 * `subscribe()` supports one or many model attributes/commands. Command values
 * are preferred when a command exists; otherwise the selected model text is
 * inspected directly, which also supports application-defined attributes.
 */
export default class Formatter {
	private readonly _subscriptions = new Set<FormatSubscription>();
	private _scheduled = false;
	private _pendingSource: Exclude<FormatChangedSource, 'initial'> = 'selection';
	private _pendingRangeStartsInRoot = false;
	private _pendingRangeEndsInRoot = false;
	private _destroyed = false;

	private readonly _dataHandler = (): void => this._schedule('data');
	private readonly _rangeHandler = (): void => this._schedule('selection');
	private readonly _attributeHandler = (): void => this._schedule('selection');
	private readonly _commandHandler = (): void => this._schedule('command');

	constructor(private readonly _editor: Editor) {
		_editor.model.on('change:data', this._dataHandler);
		_editor.model.selection.on('change:range', this._rangeHandler);
		_editor.model.selection.on('change:attribute', this._attributeHandler);
		_editor.on('command:executed', this._commandHandler);
	}

	/**
	 * Register a listener for one format.
	 *
	 * The callback follows the common `(state, details)` formatter-listener
	 * shape and the returned function unregisters it.
	 */
	formatChanged(
		name: string,
		callback: FormatChangedCallback,
		options: FormatChangedOptions = {},
	): FormatChangedUnsubscribe {
		return this.subscribe(name, event => callback(event.state, event), options);
	}

	/**
	 * Register a listener for one or multiple command/model format names.
	 */
	subscribe(
		names: string | readonly string[],
		callback: FormatChangesCallback,
		options: FormatChangedOptions = {},
	): FormatChangedUnsubscribe {
		if (this._destroyed) return () => {};
		const normalizedNames = normalizeFormatNames(names);
		if (normalizedNames.length === 0) return () => {};

		const subscription: FormatSubscription = {
			names: normalizedNames,
			callback,
			previous: new Map(),
			active: true,
		};

		for (const name of normalizedNames) {
			const current = this._readState(name);
			subscription.previous.set(name, current);
			if (options.emitInitial) {
				callback(this._createEvent(name, current, 'initial', readRootBoundaryState(this._editor.model.selection)));
			}
		}
		this._subscriptions.add(subscription);

		return () => {
			if (!subscription.active) return;
			subscription.active = false;
			this._subscriptions.delete(subscription);
			subscription.previous.clear();
		};
	}

	destroy(): void {
		if (this._destroyed) return;
		this._destroyed = true;
		this._editor.model.off('change:data', this._dataHandler);
		this._editor.model.selection.off('change:range', this._rangeHandler);
		this._editor.model.selection.off('change:attribute', this._attributeHandler);
		this._editor.off('command:executed', this._commandHandler);
		for (const subscription of this._subscriptions) {
			subscription.active = false;
			subscription.previous.clear();
		}
		this._subscriptions.clear();
	}

	private _schedule(source: Exclude<FormatChangedSource, 'initial'>): void {
		if (this._destroyed || this._subscriptions.size === 0) return;
		const boundaries = readRootBoundaryState(this._editor.model.selection);
		this._pendingRangeStartsInRoot ||= boundaries.rangeStartsInRoot;
		this._pendingRangeEndsInRoot ||= boundaries.rangeEndsInRoot;
		this._pendingSource = higherPrioritySource(this._pendingSource, source);
		if (this._scheduled) return;
		this._scheduled = true;
		queueMicrotask(() => {
			if (this._destroyed) return;
			this._scheduled = false;
			const pendingSource = this._pendingSource;
			const pendingBoundaries = {
				rangeStartsInRoot: this._pendingRangeStartsInRoot,
				rangeEndsInRoot: this._pendingRangeEndsInRoot,
			};
			this._pendingSource = 'selection';
			this._pendingRangeStartsInRoot = false;
			this._pendingRangeEndsInRoot = false;
			this._emitChanges(pendingSource, pendingBoundaries);
		});
	}

	private _emitChanges(
		source: Exclude<FormatChangedSource, 'initial'>,
		boundaries: RootBoundaryState,
	): void {
		for (const subscription of [...this._subscriptions]) {
			if (!subscription.active) continue;
			for (const name of subscription.names) {
				const current = this._readState(name);
				const previous = subscription.previous.get(name);
				if (previous && sameFormatState(previous, current)) continue;
				subscription.previous.set(name, current);
				subscription.callback(this._createEvent(name, current, source, boundaries));
			}
		}
	}

	private _readState(name: string): FormatState {
		const command = this._editor.commands.get(name);
		if (command) {
			command.refresh();
			const value = command.value;
			return { state: isActiveFormatValue(value), value };
		}

		const value = readSelectionAttributeValue(this._editor.model.selection, name);
		return { state: isActiveFormatValue(value), value };
	}

	private _createEvent(
		name: string,
		current: FormatState,
		source: FormatChangedSource,
		boundaries: RootBoundaryState,
	): FormatChangedEvent {
		const selection = this._editor.model.selection;
		return {
			editor: this._editor,
			name,
			state: current.state,
			value: current.value,
			source,
			selection,
			rangeCount: selection.rangeCount,
			isCollapsed: selection.isCollapsed,
			rangeStartsInRoot: boundaries.rangeStartsInRoot,
			rangeEndsInRoot: boundaries.rangeEndsInRoot,
		};
	}
}

interface RootBoundaryState {
	readonly rangeStartsInRoot: boolean;
	readonly rangeEndsInRoot: boolean;
}

function normalizeFormatNames(names: string | readonly string[]): readonly string[] {
	const input = typeof names === 'string' ? [names] : names;
	const unique = new Set<string>();
	for (const name of input) {
		if (typeof name !== 'string') continue;
		const normalized = name.trim();
		if (normalized) unique.add(normalized);
	}
	return [...unique];
}

function sameFormatState(a: FormatState, b: FormatState): boolean {
	return a.state === b.state && Object.is(a.value, b.value);
}

function isActiveFormatValue(value: unknown): boolean {
	return value !== undefined && value !== null && value !== false && value !== '';
}

function readSelectionAttributeValue(selection: model.Selection, name: string): unknown {
	if (selection.isCollapsed) {
		const explicit = selection.getAttribute(name);
		if (explicit !== undefined) return explicit;
		const position = selection.getFirstPosition();
		const adjacentText =
			(position?.textNode instanceof model.Text ? position.textNode : null) ??
			(position?.nodeAfter instanceof model.Text ? position.nodeAfter : null) ??
			(position?.nodeBefore instanceof model.Text ? position.nodeBefore : null);
		return adjacentText?.getAttribute(name);
	}

	let hasContent = false;
	let commonValue: unknown;
	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type !== 'text') continue;
			const value = step.item.getAttribute(name);
			if (!hasContent) {
				hasContent = true;
				commonValue = value;
				continue;
			}
			if (!Object.is(commonValue, value)) return undefined;
		}
	}
	return hasContent ? commonValue : undefined;
}

function readRootBoundaryState(selection: model.Selection): RootBoundaryState {
	const firstRange = selection.getFirstRange();
	const lastRange = selection.getLastRange();
	return {
		rangeStartsInRoot: Boolean(firstRange && firstRange.start.parent === firstRange.root),
		rangeEndsInRoot: Boolean(lastRange && lastRange.end.parent === lastRange.root),
	};
}

function higherPrioritySource(
	current: Exclude<FormatChangedSource, 'initial'>,
	next: Exclude<FormatChangedSource, 'initial'>,
): Exclude<FormatChangedSource, 'initial'> {
	const priority: Record<Exclude<FormatChangedSource, 'initial'>, number> = {
		selection: 0,
		data: 1,
		command: 2,
	};
	return priority[next] >= priority[current] ? next : current;
}
