// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import AssetManagerEditing, { readAssetManagerConfig } from './assetmanagerediting.js';
import AssetManagerView from './assetmanagerview.js';

export const ASSET_MANAGER_COMPONENT = 'assetManager';

/** Registers and optionally mounts the asset-manager browser UI. */
export default class AssetManagerUI extends Plugin {
	static override readonly pluginName = 'AssetManagerUI';
	static override readonly requires = [AssetManagerEditing];

	private _view: AssetManagerView | null = null;

	override init(): void {
		const ui = getEditorUI(this.editor);
		if (ui && !ui.componentFactory.has(ASSET_MANAGER_COMPONENT)) {
			ui.componentFactory.add(ASSET_MANAGER_COMPONENT, locale => this._createView(locale));
		}
	}

	override afterInit(): void {
		const config = readAssetManagerConfig(this.editor.config.get('assetManager'));
		if (config.container) config.container.appendChild(this.element);
		if (config.autoLoad) {
			const editing = this.editor.plugins.get('AssetManagerEditing') as AssetManagerEditing | undefined;
			void editing?.repository.refresh();
		}
	}

	get element(): HTMLElement {
		const view = this._ensureView();
		if (!view.isRendered) view.render();
		return view.element!;
	}

	override destroy(): void {
		this._view?.destroy();
		this._view = null;
		super.destroy();
	}

	private _ensureView(): AssetManagerView {
		if (!this._view || this._view.isDestroyed) this._view = this._createView(this.editor.locale);
		return this._view;
	}

	private _createView(locale: ConstructorParameters<typeof AssetManagerView>[1]): AssetManagerView {
		const editing = this.editor.plugins.get('AssetManagerEditing') as AssetManagerEditing | undefined;
		if (!editing) throw new Error('AssetManagerUI requires AssetManagerEditing');
		const view = new AssetManagerView(editing.repository, locale);
		view.on('refresh', (_info, event) => {
			const payload = event as { category?: string; search?: string };
			void editing.repository.refresh(payload);
		});
		view.on('insert', (_info, event) => {
			const payload = event as { assetId: string };
			this.editor.execute('insertAssetImage', payload);
		});
		view.on('upload', (_info, event) => {
			const payload = event as { file: File; category?: string };
			void this.editor.execute('uploadAsset', payload);
		});
		return view;
	}
}
