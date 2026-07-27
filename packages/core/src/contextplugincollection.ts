// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import type Context from './context.js';
import type ContextPlugin from './contextplugin.js';
import type { ContextPluginConstructor } from './contextplugin.js';

/**
 * Topological plugin resolver for {@link Context}.
 *
 * Cycle detection uses classic DFS (Tarjan/Kahn family); a back-edge during DFS
 * indicates a circular `requires` graph.
 *
 * Structural duplication with {@link PluginCollection} is intentional: editor-scoped
 * and context-scoped plugin graphs have different host types and lifetimes. A
 * shared internal module may land in a later refactor slice.
 *
 * @see https://en.wikipedia.org/wiki/Topological_sorting
 */
export default class ContextPluginCollection implements Iterable<ContextPlugin> {
	private readonly _plugins = new Map<string, ContextPlugin>();
	private _initOrder: string[] = [];
	private _destroyed = false;

	async init(context: Context, requested: ReadonlyArray<ContextPluginConstructor>): Promise<void> {
		const { byName, initOrder } = this._resolvePluginGraph(requested);
		this._initOrder = initOrder;

		for (const name of initOrder) {
			this._instantiate(byName.get(name)!, context);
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

	get(pluginOrName: ContextPluginConstructor | string): ContextPlugin | undefined {
		const name = typeof pluginOrName === 'string' ? pluginOrName : pluginOrName.pluginName;
		return this._plugins.get(name);
	}

	has(pluginOrName: ContextPluginConstructor | string): boolean {
		const name = typeof pluginOrName === 'string' ? pluginOrName : pluginOrName.pluginName;
		return this._plugins.has(name);
	}

	*[Symbol.iterator](): Iterator<ContextPlugin> {
		for (const name of this._initOrder) {
			const plugin = this._plugins.get(name);
			if (plugin) yield plugin;
		}
	}

	private _instantiate(ctor: ContextPluginConstructor, context: Context): ContextPlugin {
		const name = ctor.pluginName;
		if (!name) {
			throw new EditorCloneError('core:plugin-missing-name', { ctor: ctor.name });
		}
		const existing = this._plugins.get(name);
		if (existing) return existing;

		const plugin = new ctor(context);
		this._plugins.set(name, plugin);
		return plugin;
	}

	private _resolvePluginGraph(requested: ReadonlyArray<ContextPluginConstructor>): {
		byName: Map<string, ContextPluginConstructor>;
		initOrder: string[];
	} {
		const byName = new Map<string, ContextPluginConstructor>();
		const visiting = new Set<string>();
		const visited = new Set<string>();
		const initOrder: string[] = [];

		const visit = (ctor: ContextPluginConstructor): void => {
			const name = ctor.pluginName;
			if (!name) {
				throw new EditorCloneError('core:plugin-missing-name', { ctor: ctor.name });
			}
			const previous = byName.get(name);
			if (previous && previous !== ctor) {
				throw new EditorCloneError('core:plugin-duplicate-name', { name });
			}
			if (visiting.has(name)) {
				throw new EditorCloneError('core:plugin-circular-dependency', {
					cycle: [...visiting, name],
				});
			}
			if (visited.has(name)) return;

			visiting.add(name);
			byName.set(name, ctor);
			for (const dep of ctor.requires ?? []) {
				visit(dep);
			}
			visiting.delete(name);
			visited.add(name);
			initOrder.push(name);
		};

		for (const ctor of requested) visit(ctor);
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
