// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { findSelectedBlockImageForOptimizer } from './imageoptimizerutils.js';
import type { ImageOptimizerManager } from './imageoptimizermanager.js';
import type { ImageOptimizerAction } from './imageoptimizertypes.js';

export interface OptimizeImageExecuteOptions {
	readonly action?: ImageOptimizerAction;
}

/** Invokes a configured image optimizer hook for the selected block image. */
export default class OptimizeImageCommand extends Command {
	constructor(private readonly _manager: ImageOptimizerManager) {
		super();
	}

	override execute(options: OptimizeImageExecuteOptions = {}): void {
		const action = options.action;
		if (!action) return;
		void this._manager.optimize(action);
	}

	protected _checkEnabled(): boolean {
		return Boolean(
			this.editor && this._manager.hasAdapter() && findSelectedBlockImageForOptimizer(this.editor.model),
		);
	}
}
