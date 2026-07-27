// SPDX-License-Identifier: MIT

import {
	Observable,
	type Emitter,
	type EmitterCallback,
	type ListenerOptions,
} from '@editor-clone/utils';
import type Editor from './editor.js';

export interface PluginConstructor {
	new (editor: Editor): Plugin;
	readonly pluginName: string;
	readonly requires: ReadonlyArray<PluginConstructor>;
	readonly softRequires?: ReadonlyArray<PluginConstructor>;
}

/**
 * A plugin registered with the editor. Each plugin has a unique `pluginName`
 * and optional dependencies declared via `requires`.
 *
 * Subclasses must call `super.destroy()` when overriding `destroy()` so editor
 * listeners registered during `init()` are always detached.
 */
export default abstract class Plugin extends Observable {
	static readonly pluginName: string;
	static readonly requires: ReadonlyArray<PluginConstructor> = [];
	static readonly softRequires: ReadonlyArray<PluginConstructor> = [];

	readonly editor: Editor;

	constructor(editor: Editor) {
		super();
		this.editor = editor;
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
