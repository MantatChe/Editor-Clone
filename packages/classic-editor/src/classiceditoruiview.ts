// SPDX-License-Identifier: MIT

import { EditorUIView, ElementPathView, MenuBarView, ToolbarView, View, themeVar, translate } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { ElementPathItem, ToolbarItem } from '@editor-clone/ui';

/**
 * Contenteditable region inside the classic editor chrome.
 */
class EditableView extends View {
	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = 'ck ck-content ck-editor__editable';
		element.style.background = themeVar('contentBackground');
		element.style.color = themeVar('contentText');
		// Editing view must show the document text as authored. Without this,
		// HTML/CSS collapses repeated ordinary spaces visually even though the
		// model and DOM text node contain every inserted space.
		element.style.whiteSpace = 'pre-wrap';
		// Host applications sometimes disable text selection globally (notably
		// mobile shells that set `user-select: none` on html/body). A contenteditable
		// root must explicitly opt back into selectable text so iOS Safari keeps
		// accepting typed input after focus.
		element.style.userSelect = 'text';
		element.style.setProperty('-webkit-user-select', 'text');
		element.setAttribute('contenteditable', 'true');
		element.setAttribute('role', 'textbox');
		element.setAttribute('aria-multiline', 'true');
		// Keep raw editing input deterministic. OS/browser text services can
		// otherwise turn repeated spaces into punctuation (e.g. "." / "。")
		// and feed that as `beforeinput` data even though the user only pressed
		// Space. Higher-level autocorrect can be added explicitly later.
		element.setAttribute('spellcheck', 'false');
		element.setAttribute('autocorrect', 'off');
		element.setAttribute('autocapitalize', 'off');
		element.setAttribute('autocomplete', 'off');
		element.setAttribute('data-editor-clone-editable', 'true');
		// Several browser proofing extensions key their replacement pipeline off
		// this de-facto contenteditable marker before dispatching target-ranged
		// `insertReplacementText` events.
		element.setAttribute('data-slate-editor', 'true');
		return element;
	}
}

/**
 * Classic editor layout: toolbar on top, editable below.
 */
export default class ClassicEditorUIView extends EditorUIView {
	readonly editableView: EditableView;
	readonly elementPathView: ElementPathView;
	private menuBarView: MenuBarView | null = null;

	constructor(locale?: Locale) {
		super(locale);
		this.editableView = new EditableView();
		this.elementPathView = new ElementPathView(locale);
		this.editable = this.editableView;
	}

	override render(): void {
		if (this.isRendered) return;
		super.render();
		if (!this.element) return;

		this.element.style.minWidth = '0px';
		this.element.style.maxWidth = '100%';

		const main = document.createElement('div');
		main.className = 'ck ck-editor__main';
		main.style.minWidth = '0px';
		main.style.maxWidth = '100%';

		if (this.menuBarView?.element) {
			this.element.appendChild(this.menuBarView.element);
		}
		if (this.toolbar?.element) {
			this.element.appendChild(this.toolbar.element);
		}
		main.appendChild(this._ensureEditable());
		this.element.appendChild(main);
		this.elementPathView.render();
		this.registerChild(this.elementPathView);
		this.element.appendChild(this.elementPathView.element!);
	}

	setMenuBar(menuBar: MenuBarView): void {
		this.menuBarView = menuBar;
		menuBar.render();
		this.registerChild(menuBar);
	}

	setToolbarItems(items: ReadonlyArray<ToolbarItem>): void {
		if (!this.toolbar) {
			this.toolbar = new ToolbarView(this.get('locale') as Locale | undefined);
			this.toolbar.set({ label: translate(this, 'Editor toolbar') });
		}
		this.toolbar.setItems(items);
	}

	setElementPathItems(items: ReadonlyArray<ElementPathItem>): void {
		this.elementPathView.setItems(items);
	}

	/** Applies in-flow inline-editor chrome without installing external stylesheets. */
	setInlineMode(stickyToolbarTop: number): void {
		if (!this.element || !this.editableView.element) return;
		this.element.classList.add('ck-editor--inline');
		this.element.dataset.editorCloneEditorMode = 'inline';
		Object.assign(this.element.style, {
			position: 'relative',
			width: '100%',
			background: 'transparent',
		});

		const editable = this.editableView.element;
		editable.classList.add('ck-editor__editable_inline');
		Object.assign(editable.style, {
			minHeight: '1.5em',
			background: 'transparent',
			border: '0',
			boxShadow: 'none',
			outlineOffset: '2px',
		});

		const toolbar = this.toolbar?.element;
		if (toolbar) {
			toolbar.classList.add('ck-toolbar--inline');
			Object.assign(toolbar.style, {
				position: 'sticky',
				top: `${stickyToolbarTop}px`,
				zIndex: '20',
			});
		}
	}

	private _ensureEditable(): HTMLElement {
		this.editableView.render();
		return this.editableView.element!;
	}
}
