// SPDX-License-Identifier: MIT

import {
	Observable,
	type Emitter,
	type EmitterCallback,
	type ListenerOptions,
} from '@editor-clone/utils';
import type Context from './context.js';

export interface ContextPluginConstructor {
	new (context: Context): ContextPlugin;
	readonly pluginName: string;
	readonly requires: ReadonlyArray<ContextPluginConstructor>;
}

/**
 * A plugin scoped to a shared {@link Context} rather than a single editor.
 *
 * Subclasses must call `super.destroy()` when overriding `destroy()` so context
 * listeners registered during `init()` are always detached.
 */
export default abstract class ContextPlugin extends Observable {
	static readonly pluginName: string;
	static readonly requires: ReadonlyArray<ContextPluginConstructor> = [];

	readonly context: Context;

	constructor(context: Context) {
		super();
		this.context = context;
	}

	init?(): void | Promise<void>;

	afterInit?(): void | Promise<void>;

	override listenTo(emitter: Emitter, event: string, callback: EmitterCallback, options?: ListenerOptions): void {
		super.listenTo(emitter, event, callback, options);
	}

	/**
	 * Tear down plugin listeners. Override to add custom cleanup but always call
	 * `super.destroy()` so `stopListening()` runs.
	 */
	override stopListening(emitter?: Emitter, event?: string, callback?: EmitterCallback): void {
		super.stopListening(emitter, event, callback);
	}

	destroy(): void | Promise<void> {
		this.stopListening();
	}
}
