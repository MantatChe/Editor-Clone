// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { FocusTracker } from '@editor-clone/utils';
import ComponentFactory from './componentfactory.js';
import type EditorUIView from './editoruiview.js';
import AriaLiveAnnouncer from './arialiveannouncer.js';
import { applyThemeTo, resolveEditorTheme } from './theme.js';
import type {
	EditorThemeConfig,
	EditorThemeStylesheetConfig,
	ResolvedEditorTheme,
} from './theme.js';

let editorThemeOwnerCounter = 0;

type ThemeStylesheetKind = 'ui' | 'content';

interface NormalizedThemeStylesheet {
	readonly href: string;
	readonly media: string;
	readonly integrity: string;
	readonly crossOrigin: '' | 'anonymous' | 'use-credentials';
	readonly referrerPolicy: string;
	readonly nonce: string;
}

/**
 * Abstract bridge between an `@editor-clone/core` Editor instance and its UI views.
 *
 * Architecture §5.5 also lists `tooltipManager` and `ariaLiveAnnouncer` on the
 * concrete editor UI — those land in P0-S12 `ClassicEditorUI` integration.
 */
export default abstract class EditorUI {
	readonly editor: Editor;
	readonly componentFactory: ComponentFactory;
	readonly focusTracker: FocusTracker = new FocusTracker();
	readonly ariaLiveAnnouncer: AriaLiveAnnouncer = new AriaLiveAnnouncer();
	abstract readonly view: EditorUIView;
	private readonly _themeOwner = `editor-clone-theme-${++editorThemeOwnerCounter}`;
	private readonly _themeStylesheets = new Map<ThemeStylesheetKind, HTMLLinkElement>();
	private _theme: ResolvedEditorTheme | null = null;

	constructor(editor: Editor) {
		this.editor = editor;
		editor.config.define({
			ui: {
				popupContainer: null,
				popupZIndex: 10000,
			},
			popupContainer: null,
		});
		this.componentFactory = new ComponentFactory(editor.locale, editor);
	}

	getEditableElement(rootName = 'main'): HTMLElement | null {
		if (rootName !== 'main') return null;
		const element = this.view.editable?.element;
		return element instanceof HTMLElement ? element : null;
	}

	get theme(): ResolvedEditorTheme | null {
		return this._theme;
	}

	/**
	 * Applies a complete editor theme in place, including optional UI/content
	 * stylesheet addresses. Existing editor state and DOM mounts are preserved.
	 */
	setTheme(config: EditorThemeConfig): void {
		const root = this.view.element;
		if (!root) throw new Error('Editor UI must be rendered before applying a theme.');
		const theme = resolveEditorTheme(config);
		const document = root.ownerDocument;
		// Resolve and validate both addresses before mutating any live theme state.
		const uiStylesheet = normalizeThemeStylesheet(theme.uiStylesheet, document);
		const contentStylesheet = normalizeThemeStylesheet(theme.contentStylesheet, document);
		const editable = this.getEditableElement();

		applyThemeTo(root, theme.tokens);
		root.dataset.editorCloneThemeOwner = this._themeOwner;
		root.dataset.editorCloneTheme = theme.name;
		root.dataset.editorCloneThemeMode = theme.mode;
		root.style.colorScheme = theme.mode;
		if (editable) {
			editable.dataset.editorCloneTheme = theme.name;
			editable.dataset.editorCloneThemeMode = theme.mode;
			editable.style.colorScheme = theme.mode;
		}

		this._syncThemeStylesheet('ui', uiStylesheet, document);
		this._syncThemeStylesheet('content', contentStylesheet, document);
		this._theme = theme;
		this.editor.fire('theme:change', { theme });
	}

	destroy(): void {
		for (const link of this._themeStylesheets.values()) link.remove();
		this._themeStylesheets.clear();
		this._theme = null;
		this.ariaLiveAnnouncer.destroy();
		this.focusTracker.destroy();
		this.view.destroy();
	}

	private _syncThemeStylesheet(
		kind: ThemeStylesheetKind,
		stylesheet: NormalizedThemeStylesheet | null,
		document: Document,
	): void {
		const current = this._themeStylesheets.get(kind);
		if (!stylesheet) {
			current?.remove();
			this._themeStylesheets.delete(kind);
			return;
		}

		const link = current ?? document.createElement('link');
		link.rel = 'stylesheet';
		link.dataset.editorCloneThemeOwner = this._themeOwner;
		link.dataset.editorCloneThemeStylesheet = kind;
		link.href = stylesheet.href;
		syncOptionalAttribute(link, 'media', stylesheet.media);
		syncOptionalAttribute(link, 'integrity', stylesheet.integrity);
		syncOptionalAttribute(link, 'crossorigin', stylesheet.crossOrigin);
		syncOptionalAttribute(link, 'referrerpolicy', stylesheet.referrerPolicy);
		syncOptionalAttribute(link, 'nonce', stylesheet.nonce);
		if (!current) {
			document.head.appendChild(link);
			this._themeStylesheets.set(kind, link);
		}
	}
}

function normalizeThemeStylesheet(
	config: EditorThemeStylesheetConfig | null,
	document: Document,
): NormalizedThemeStylesheet | null {
	if (config === null) return null;
	const descriptor = typeof config === 'string' ? { href: config } : config;
	const href = typeof descriptor?.href === 'string' ? descriptor.href.trim() : '';
	if (!href) throw new Error('Editor theme stylesheet href must be a non-empty string.');
	let resolved: URL;
	try {
		resolved = new URL(href, safeDocumentBaseUrl(document));
	} catch {
		throw new Error(`Invalid editor theme stylesheet URL: ${href}`);
	}
	if (!['http:', 'https:', 'data:', 'blob:'].includes(resolved.protocol)) {
		throw new Error(`Unsafe editor theme stylesheet protocol: ${resolved.protocol}`);
	}
	return {
		href,
		media: normalizeOptionalString(descriptor.media),
		integrity: normalizeOptionalString(descriptor.integrity),
		crossOrigin:
			descriptor.crossOrigin === 'anonymous' || descriptor.crossOrigin === 'use-credentials'
				? descriptor.crossOrigin
				: '',
		referrerPolicy: normalizeOptionalString(descriptor.referrerPolicy),
		nonce: normalizeOptionalString(descriptor.nonce),
	};
}

function safeDocumentBaseUrl(document: Document): string {
	try {
		const base = new URL(document.baseURI);
		if (base.protocol === 'http:' || base.protocol === 'https:') return base.href;
	} catch {
		// Fall through to a deterministic browser-safe validation base.
	}
	return 'http://localhost/';
}

function normalizeOptionalString(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function syncOptionalAttribute(element: HTMLElement, name: string, value: string): void {
	if (value) {
		element.setAttribute(name, value);
	} else {
		element.removeAttribute(name);
	}
}
