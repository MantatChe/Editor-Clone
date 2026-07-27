// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import Config from './config.js';
import ContextPluginCollection from './contextplugincollection.js';
import type { ContextPluginConstructor } from './contextplugin.js';

export interface ContextCreateConfig {
	readonly plugins?: ReadonlyArray<ContextPluginConstructor>;
	readonly [key: string]: unknown;
}

/**
 * Shared container for services reused across multiple editor instances.
 */
export default class Context extends Observable {
	readonly config = new Config();
	readonly plugins = new ContextPluginCollection();

	private _destroyed = false;

	static async create(config: ContextCreateConfig = {}): Promise<Context> {
		const context = new Context();
		const { plugins = [], ...rest } = config;
		if (Object.keys(rest).length > 0) {
			context.config.set(rest);
		}
		context.config.define({ plugins: [] });
		await context.plugins.init(context, plugins);
		await context.plugins.afterInit();
		context.config.freeze();
		context.fire('ready');
		return context;
	}

	async destroy(): Promise<void> {
		if (this._destroyed) return;
		this._destroyed = true;
		this.fire('destroy');
		await this.plugins.destroy();
		this.stopListening();
	}
}
