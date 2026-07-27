// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import type Editor from './editor.js';
import type Plugin from './plugin.js';
import type { PluginConstructor } from './plugin.js';

export type PluginIdentifier = PluginConstructor | string;

export interface PluginCollectionInitOptions {
	readonly removePlugins?: ReadonlyArray<PluginIdentifier>;
}

/**
 * Manages plugin registration, lifecycle, and topological ordering.
 *
 * Dependency resolution uses depth-first search with a visiting set for cycle
 * detection (standard topological-sort prelude). Plugins are **instantiated**
 * in the same topological order as `init` / `afterInit` / `destroy` hooks.
 *
 * @see https://en.wikipedia.org/wiki/Topological_sorting#Depth-first_search
 */
export default class PluginCollection implements Iterable<Plugin> {
	private readonly _plugins = new Map<string, Plugin>();
	private _initOrder: string[] = [];
	private _destroyed = false;

	async init(
		editor: Editor,
		requested: ReadonlyArray<PluginConstructor>,
		options: PluginCollectionInitOptions = {},
	): Promise<void> {
		const { byName, initOrder } = this._resolvePluginGraph(requested, normalizeRemovedPlugins(options.removePlugins));
		this._initOrder = initOrder;

		for (const name of initOrder) {
			this._instantiate(byName.get(name)!, editor);
		}

		await this._runLifecycle('init');
	}

	async afterInit(): Promise<void> {
		await this._runLifecycle('afterInit');
	}

	async destroy(): Promise<void> {
		if (this._destroyed) return;
		this._destroyed = true;

		const promises: Promise<void>[] = [];
		for (let i = this._initOrder.length - 1; i >= 0; i--) {
			const name = this._initOrder[i]!;
			const plugin = this._plugins.get(name);
			const result = plugin?.destroy();
			if (result instanceof Promise) promises.push(result);
		}
		await Promise.all(promises);
		this._plugins.clear();
		this._initOrder = [];
	}

	add(pluginClass: PluginConstructor, editor: Editor): Plugin {
		return this._instantiate(pluginClass, editor);
	}

	get(pluginOrName: PluginConstructor | string): Plugin | undefined {
		const name = typeof pluginOrName === 'string' ? pluginOrName : pluginOrName.pluginName;
		return this._plugins.get(name);
	}

	has(pluginOrName: PluginConstructor | string): boolean {
		const name = typeof pluginOrName === 'string' ? pluginOrName : pluginOrName.pluginName;
		return this._plugins.has(name);
	}

	*[Symbol.iterator](): Iterator<Plugin> {
		for (const name of this._initOrder) {
			const plugin = this._plugins.get(name);
			if (plugin) yield plugin;
		}
	}

	private _instantiate(pluginClass: PluginConstructor, editor: Editor): Plugin {
		assertPluginConstructor(pluginClass);
		const name = pluginClass.pluginName;
		const existing = this._plugins.get(name);
		if (existing) return existing;

		const plugin = new pluginClass(editor);
		this._plugins.set(name, plugin);
		return plugin;
	}

	private _resolvePluginGraph(
		requested: ReadonlyArray<PluginConstructor>,
		removedPlugins: ReadonlySet<string>,
	): {
		byName: Map<string, PluginConstructor>;
		initOrder: string[];
	} {
		const byName = new Map<string, PluginConstructor>();

		const collectHardReachable = (ctor: PluginConstructor): void => {
			assertPluginConstructor(ctor);
			const name = ctor.pluginName;
			if (removedPlugins.has(name)) return;
			const previous = byName.get(name);
			if (previous && previous !== ctor) {
				throw new EditorCloneError('core:plugin-duplicate-name', { name });
			}
			if (previous) return;
			byName.set(name, ctor);
			for (const dep of ctor.requires ?? []) {
				collectHardReachable(dep);
			}
		};

		for (const ctor of requested) collectHardReachable(ctor);

		const visiting = new Set<string>();
		const visited = new Set<string>();
		const initOrder: string[] = [];

		const visitResolved = (name: string): void => {
			if (visited.has(name)) return;
			if (visiting.has(name)) {
				throw new EditorCloneError('core:plugin-circular-dependency', {
					cycle: [...visiting, name],
				});
			}

			const ctor = byName.get(name);
			if (!ctor) return;

			visiting.add(name);
			for (const dep of ctor.requires ?? []) {
				visitDependency(dep, true);
			}
			for (const dep of ctor.softRequires ?? []) {
				visitDependency(dep, false);
			}
			visiting.delete(name);
			visited.add(name);
			initOrder.push(name);
		};

		const visitDependency = (dep: PluginConstructor, hard: boolean): void => {
			assertPluginConstructor(dep);
			const depName = dep.pluginName;
			if (removedPlugins.has(depName)) return;
			const resolved = byName.get(depName);
			if (!resolved) {
				if (hard) collectHardReachable(dep);
				else return;
			} else if (resolved !== dep) {
				throw new EditorCloneError('core:plugin-duplicate-name', { name: depName });
			}
			visitResolved(depName);
		};

		for (const name of byName.keys()) visitResolved(name);
		return { byName, initOrder };
	}

	private async _runLifecycle(phase: 'init' | 'afterInit'): Promise<void> {
		for (const name of this._initOrder) {
			const plugin = this._plugins.get(name);
			const hook = phase === 'init' ? plugin?.init : plugin?.afterInit;
			const result = hook?.call(plugin);
			if (result instanceof Promise) await result;
		}
	}
}

function normalizeRemovedPlugins(removePlugins: ReadonlyArray<PluginIdentifier> | undefined): ReadonlySet<string> {
	const names = new Set<string>();
	for (const plugin of removePlugins ?? []) {
		if (typeof plugin === 'string') {
			if (plugin) names.add(plugin);
		} else if (plugin.pluginName) {
			names.add(plugin.pluginName);
		}
	}
	return names;
}

function assertPluginConstructor(pluginClass: PluginConstructor): void {
	if (isEditorConstructorLike(pluginClass)) {
		throw new EditorCloneError('core:editor-class-in-plugin-list', { ctor: pluginClass.name });
	}

	if (!pluginClass.pluginName) {
		throw new EditorCloneError('core:plugin-missing-name', { ctor: pluginClass.name });
	}
}

function isEditorConstructorLike(pluginClass: PluginConstructor): boolean {
	const prototype = pluginClass.prototype as Record<string, unknown> | undefined;
	if (!prototype) return false;

	return (
		typeof prototype._bootstrap === 'function' &&
		typeof prototype.setData === 'function' &&
		typeof prototype.getData === 'function' &&
		typeof prototype.execute === 'function'
	);
}
