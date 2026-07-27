// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { applyUiLanguageAttributes } from './i18n/direction.js';
import View from './view.js';
import type ToolbarView from './toolbarview.js';

/**
 * Abstract editor UI layout — subclasses provide concrete arrangements
 * (ClassicEditorUIView, InlineEditorUIView, etc. in later slices).
 */
export default abstract class EditorUIView extends View {
	toolbar: ToolbarView | null = null;
	editable: View | null = null;

	constructor(locale?: Locale) {
		super();
		this.set({ locale });
		this.on('change:locale', () => this._syncUiLanguageAttributes());
	}

	override render(): void {
		super.render();
		this._syncUiLanguageAttributes();
	}

	protected override createElement(): HTMLElement {
		const root = document.createElement('div');
		root.className = 'ck ck-editor';
		root.setAttribute('data-editor-clone-editor-ui', 'true');
		applyUiLanguageAttributes(root, this);
		return root;
	}

	private _syncUiLanguageAttributes(): void {
		if (this.element) applyUiLanguageAttributes(this.element, this);
	}
}
