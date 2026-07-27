// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MinimapController from './minimapcontroller.js';
import MinimapView from './minimapview.js';
import { readMinimapConfig } from './minimapconfig.js';

/**
 * Editor UI accessor shape (mirrors pagination's approach).
 */
interface EditorWithUI {
	ui?: {
		view?: {
			editableView?: {
				element?: HTMLElement | null;
			};
			element?: HTMLElement | null;
		};
	};
}

/**
 * Minimap plugin that shows a scaled-down overview of the full document
 * structure, similar to VS Code's minimap.
 *
 * Configure via `editor.config.minimap`:
 *
 * ```ts
 * ClassicEditor.create(element, {
 *   minimap: {
 *     position: 'right',   // 'left' | 'right'
 *     width: 120,          // pixels
 *     scale: 0.1,          // 10% of document size
 *     enabled: true
 *   }
 * });
 * ```
 */
export default class Minimap extends Plugin {
	static override readonly pluginName = 'Minimap';

	private _controller: MinimapController | null = null;
	private _view: MinimapView | null = null;

	override init(): void {
		const config = readMinimapConfig(this.editor);
		if (!config.enabled) return;

		this._controller = new MinimapController(this.editor);
		this._view = new MinimapView(this._controller);
	}

	override afterInit(): void {
		if (!this._controller || !this._view) return;

		// Resolve an anchor element to mount the minimap into.
		// We prefer the editor UI wrapper; fall back to the editable's parent.
		const ui = (this.editor as unknown as EditorWithUI).ui;
		const anchor =
			ui?.view?.element ??
			ui?.view?.editableView?.element?.parentElement ??
			null;

		if (!anchor) return;

		// Ensure the anchor is positioned so the absolute minimap works.
		const position = getComputedStyle(anchor).position;
		if (position === 'static') {
			anchor.style.position = 'relative';
		}

		this._controller.start();
		this._view.mount(anchor);
		this._view.render();
	}

	override destroy(): void | Promise<void> {
		this._view?.destroy();
		this._controller?.destroy();
		this._view = null;
		this._controller = null;
		return super.destroy();
	}
}
