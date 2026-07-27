// SPDX-License-Identifier: MIT

import { uid, type Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
	translate,
} from '@editor-clone/ui';
import type { NormalizedLinkManualDecorator } from './decorators/linkdecoratorconfig.js';
import type { LinkCommandValue } from './linkcommand.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M8.2 6.2l1-1a3.1 3.1 0 0 1 4.4 4.4l-2 2a3.1 3.1 0 0 1-4.1.25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M11.8 13.8l-1 1a3.1 3.1 0 0 1-4.4-4.4l2-2a3.1 3.1 0 0 1 4.1-.25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

export interface LinkDialogExecuteValue {
	readonly href: string;
	readonly decorators: Record<string, boolean>;
}

export interface LinkQueryParametersFieldConfig {
	readonly label?: string;
	readonly ariaLabel?: string;
	readonly placeholder?: string;
}

export interface LinkListItem {
	readonly title: string;
	/** URL selected by this item. Omit it for a non-selectable group label. */
	readonly href?: string;
	/** Alias accepted for integrations whose link-list schema names the URL `value`. */
	readonly value?: string;
	/** Nested predefined links. A parent may remain selectable when it also has a URL. */
	readonly children?: readonly LinkListItem[];
}

export type LinkListSource =
	| readonly LinkListItem[]
	| (() => readonly LinkListItem[] | Promise<readonly LinkListItem[]>);

export interface LinkDocumentUploadContext {
	readonly signal: AbortSignal;
	readonly reportProgress: (loaded: number, total?: number) => void;
}

export interface LinkDocumentUploadResult {
	readonly url: string;
}

export interface LinkDocumentUploadOptions {
	readonly handler: (
		file: File,
		context: LinkDocumentUploadContext,
	) => string | LinkDocumentUploadResult | Promise<string | LinkDocumentUploadResult>;
	readonly accept?: string | readonly string[];
	readonly maxBytes?: number;
}

export interface LinkDialogOptions {
	readonly queryParameters?: boolean | LinkQueryParametersFieldConfig;
	readonly linkList?: LinkListSource;
	readonly upload?: LinkDocumentUploadOptions;
}

/** Compact toolbar dialog for create/edit/unlink link flows. */
export default class LinkDialogView extends View {
	private readonly _id = `editor-link-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _urlInput: HTMLInputElement | null = null;
	private _queryParametersInput: HTMLInputElement | null = null;
	private _bookmarkSelect: HTMLSelectElement | null = null;
	private _linkListSelect: HTMLSelectElement | null = null;
	private _uploadInput: HTMLInputElement | null = null;
	private _uploadStatus: HTMLElement | null = null;
	private _applyButton: HTMLButtonElement | null = null;
	private _unlinkButton: HTMLButtonElement | null = null;
	private readonly _manualInputs = new Map<string, HTMLInputElement>();
	private readonly _manualDecorators: readonly NormalizedLinkManualDecorator[];
	private readonly _queryParametersField: LinkQueryParametersFieldConfig | null;
	private readonly _linkListSource: LinkListSource | null;
	private readonly _documentUpload: LinkDocumentUploadOptions | null;
	private _bookmarks: readonly string[] = [];
	private _selectUrlOnNextValueSync = false;
	private _draftValue: LinkCommandValue | null = null;
	private _draftBaseValue: LinkCommandValue | null = null;
	private _syncingValue = false;
	private _linkListLoadToken = 0;
	private _uploadController: AbortController | null = null;
	private readonly _onDocumentMouseDown = (event: Event): void => {
		if (!this.isOpen() || !this.element) return;
		const target = event.target;
		if (target instanceof Node && this.element.contains(target)) return;
		if (target instanceof Node && this._panel?.contains(target)) return;
		this.close();
	};

	constructor(
		locale: Locale | undefined,
		manualDecorators: readonly NormalizedLinkManualDecorator[],
		options: LinkDialogOptions = {},
	) {
		super();
		this._manualDecorators = manualDecorators;
		this._queryParametersField = normalizeQueryParametersFieldConfig(options.queryParameters);
		this._linkListSource = normalizeLinkListSource(options.linkList);
		this._documentUpload = normalizeDocumentUploadOptions(options.upload);
		this.set({ locale, label: translate(locale, 'Link'), isEnabled: false, value: { href: null, decorators: {} } });
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:value', () => this._syncValue());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(bookmarks: readonly string[] = this._bookmarks): void {
		if (!this.element) this.render();
		this.setBookmarks(bookmarks);
		this._setPanelOpen(true);
		void this._loadLinkList();
		this._selectUrlOnNextValueSync = true;
		this._syncValue();
		this._focusAndSelectUrlInput();
		queueMicrotask(() => {
			if (!this.isOpen() || !this._selectUrlOnNextValueSync) return;
			this._focusAndSelectUrlInput();
			this._selectUrlOnNextValueSync = false;
		});
		setTimeout(() => {
			if (!this.isOpen() || !this._urlInput?.value) return;
			this._focusAndSelectUrlInput();
			this._selectUrlOnNextValueSync = false;
		}, 0);
	}

	setBookmarks(bookmarks: readonly string[]): void {
		this._bookmarks = bookmarks;
		this._syncBookmarks();
	}

	close(): void {
		const wasOpen = this.isOpen();
		this._setPanelOpen(false);
		if (wasOpen) this.fire('close');
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	override destroy(): void {
		this._linkListLoadToken++;
		this._uploadController?.abort();
		this._uploadController = null;
		if (typeof document !== 'undefined') {
			document.removeEventListener('mousedown', this._onDocumentMouseDown, true);
		}
		this._restorePanelToHost();
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const linkLabel = this._t('Link');
		const linkToolbarLabel = this._t('Link toolbar');
		const urlLabelText = this._t('URL');
		const linkUrlLabel = this._t('Link URL');
		const queryLabelText = this._t(this._queryParametersField?.label ?? 'Query string');
		const queryInputLabel = this._t(this._queryParametersField?.ariaLabel ?? 'Link query string');
		const bookmarkLabelText = this._t('Bookmark');
		const linkBookmarkLabel = this._t('Link bookmark');
		const predefinedLinkLabelText = this._t('Predefined link');
		const uploadDocumentLabelText = this._t('Upload document');
		const applyLabel = this._t('Apply');
		const applyLinkLabel = this._t('Apply link');
		const unlinkLabel = this._t('Unlink');
		const host = document.createElement('span');
		host.className = 'ck ck-link-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			boxSizing: 'border-box',
			width: '2rem',
			height: '2rem',
			flexShrink: '0',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button';
		button.setAttribute('aria-label', linkLabel);
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel(
			linkLabel,
		)}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else {
				this.fire('requestBookmarks');
				this.open(this._bookmarks);
			}
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-link-dialog__panel';
		panel.hidden = true;
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-label', linkToolbarLabel);
		panel.setAttribute('aria-modal', 'false');
		// Keep the editable DOM selection when focus moves into the balloon (APG toolbar pattern).
		panel.addEventListener('mousedown', event => event.preventDefault());
		panel.addEventListener('keydown', event => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			this.close();
		});
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'minmax(0, max-content) minmax(12rem, 18rem)',
			gap: '0.35rem 0.5rem',
			alignItems: 'center',
			maxWidth: 'min(90vw, 30rem)',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const urlLabel = document.createElement('label');
		urlLabel.textContent = urlLabelText;
		styleLinkDialogLabel(urlLabel);
		const url = document.createElement('input');
		url.id = `${this._id}-url`;
		urlLabel.htmlFor = url.id;
		url.type = 'url';
		url.inputMode = 'url';
		url.placeholder = this._t('https://example.com or #bookmark');
		url.setAttribute('aria-label', linkUrlLabel);
		url.setAttribute('data-1p-ignore', 'true');
		Object.assign(url.style, { width: '100%', height: '1.8rem', boxSizing: 'border-box' });
		url.addEventListener('input', () => this._rememberDraft());
		url.addEventListener('keydown', event => {
			if (selectAllTextControlOnShortcut(event)) return;
			if (event.key === 'Enter') {
				event.preventDefault();
				this._apply();
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		let queryLabel: HTMLLabelElement | null = null;
		let queryInput: HTMLInputElement | null = null;
		if (this._queryParametersField) {
			queryLabel = document.createElement('label');
			queryLabel.textContent = queryLabelText;
			styleLinkDialogLabel(queryLabel);
			queryInput = document.createElement('input');
			queryInput.id = `${this._id}-query`;
			queryLabel.htmlFor = queryInput.id;
			queryInput.type = 'text';
			queryInput.inputMode = 'url';
			queryInput.placeholder = this._t(this._queryParametersField.placeholder ?? '?utm_source=newsletter or #section');
			queryInput.setAttribute('aria-label', queryInputLabel);
			queryInput.setAttribute('data-1p-ignore', 'true');
			Object.assign(queryInput.style, { width: '100%', height: '1.8rem', boxSizing: 'border-box' });
			queryInput.addEventListener('input', () => this._rememberDraft());
			queryInput.addEventListener('keydown', event => {
				if (selectAllTextControlOnShortcut(event)) return;
				if (event.key === 'Enter') {
					event.preventDefault();
					this._apply();
				}
				if (event.key === 'Escape') {
					event.preventDefault();
					this.close();
				}
			});
		}

		const bookmarkLabel = document.createElement('label');
		bookmarkLabel.textContent = bookmarkLabelText;
		styleLinkDialogLabel(bookmarkLabel);
		const bookmark = document.createElement('select');
		bookmark.id = `${this._id}-bookmark`;
		bookmarkLabel.htmlFor = bookmark.id;
		bookmark.setAttribute('aria-label', linkBookmarkLabel);
		Object.assign(bookmark.style, { width: '100%', height: '1.8rem' });
		bookmark.addEventListener('change', () => {
			if (bookmark.value && this._urlInput) this._urlInput.value = `#${bookmark.value}`;
			this._rememberDraft();
		});

		panel.append(urlLabel, url);
		if (queryLabel && queryInput) panel.append(queryLabel, queryInput);
		panel.append(bookmarkLabel, bookmark);

		let linkListSelect: HTMLSelectElement | null = null;
		if (this._linkListSource) {
			const linkListLabel = document.createElement('label');
			linkListLabel.textContent = predefinedLinkLabelText;
			styleLinkDialogLabel(linkListLabel);
			linkListSelect = document.createElement('select');
			linkListSelect.id = `${this._id}-predefined`;
			linkListLabel.htmlFor = linkListSelect.id;
			linkListSelect.setAttribute('aria-label', predefinedLinkLabelText);
			Object.assign(linkListSelect.style, { width: '100%', height: '1.8rem' });
			linkListSelect.addEventListener('change', () => {
				if (linkListSelect?.value && this._urlInput) this._urlInput.value = linkListSelect.value;
				this._rememberDraft();
			});
			panel.append(linkListLabel, linkListSelect);
		}

		let uploadInput: HTMLInputElement | null = null;
		let uploadStatus: HTMLElement | null = null;
		if (this._documentUpload) {
			const uploadLabel = document.createElement('label');
			uploadLabel.textContent = uploadDocumentLabelText;
			styleLinkDialogLabel(uploadLabel);
			uploadInput = document.createElement('input');
			uploadInput.id = `${this._id}-upload`;
			uploadLabel.htmlFor = uploadInput.id;
			uploadInput.type = 'file';
			uploadInput.setAttribute('aria-label', uploadDocumentLabelText);
			const accept = normalizeAcceptTokens(this._documentUpload.accept);
			if (accept.length) uploadInput.accept = accept.join(',');
			uploadInput.addEventListener('change', () => void this._uploadSelectedDocument());
			Object.assign(uploadInput.style, { width: '100%', minWidth: '0' });

			uploadStatus = document.createElement('span');
			uploadStatus.setAttribute('role', 'status');
			uploadStatus.setAttribute('aria-live', 'polite');
			uploadStatus.style.gridColumn = '2';
			uploadStatus.style.minHeight = '1em';
			panel.append(uploadLabel, uploadInput, uploadStatus);
		}

		for (const decorator of this._manualDecorators) {
			const label = document.createElement('label');
			const decoratorLabel = this._t(decorator.label);
			label.textContent = decoratorLabel;
			styleLinkDialogLabel(label);
			const input = document.createElement('input');
			input.id = `${this._id}-decorator-${decorator.id}`;
			label.htmlFor = input.id;
			input.type = 'checkbox';
			input.setAttribute('aria-label', decoratorLabel);
			syncManualInputStateAttributes(input);
			input.addEventListener('change', () => {
				syncManualInputStateAttributes(input);
				this._rememberDraft();
			});
			this._manualInputs.set(decorator.id, input);
			panel.append(label, input);
		}

		const actions = document.createElement('span');
		actions.style.gridColumn = '1 / span 2';
		actions.style.display = 'inline-flex';
		actions.style.gap = '0.35rem';
		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = applyLabel;
		apply.setAttribute('aria-label', applyLinkLabel);
		apply.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});
		const unlink = document.createElement('button');
		unlink.type = 'button';
		unlink.textContent = unlinkLabel;
		unlink.setAttribute('aria-label', unlinkLabel);
		unlink.addEventListener('click', event => {
			event.preventDefault();
			this._clearDraft();
			this.fire('unlink');
			this.close();
		});
		actions.append(apply, unlink);
		panel.append(actions);

		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._urlInput = url;
		this._queryParametersInput = queryInput;
		this._bookmarkSelect = bookmark;
		this._linkListSelect = linkListSelect;
		this._uploadInput = uploadInput;
		this._uploadStatus = uploadStatus;
		this._applyButton = apply;
		this._unlinkButton = unlink;
		this._syncEnabled();
		this._syncValue();
		this._syncBookmarks();
		this._syncLinkList([]);
		return host;
	}

	private _apply(): void {
		const href = this._composeInputHrefForExecute();
		const decorators: Record<string, boolean> = {};
		for (const [id, input] of this._manualInputs) decorators[id] = input.checked;
		this._clearDraft();
		this.fire('execute', { href, decorators } satisfies LinkDialogExecuteValue);
		this.close();
	}

	private _syncEnabled(): void {
		if (!this._button) return;
		const enabled = Boolean(this.get('isEnabled'));
		this._button.disabled = !enabled;
		if (this._uploadInput && !this._uploadController) this._uploadInput.disabled = !enabled;
		if (this._applyButton && !this._uploadController) this._applyButton.disabled = !enabled;
		this._button.style.opacity = enabled ? '1' : '0.55';
		this._button.style.cursor = enabled ? 'pointer' : 'default';
		// Close when the command disables and focus already left the balloon (not mid-form edit).
		if (!enabled && !this._panelHasFocus()) this.close();
	}

	private _panelHasFocus(): boolean {
		if (!this._panel || this._panel.hidden) return false;
		const active = typeof document !== 'undefined' ? document.activeElement : null;
		return !!active && this._panel.contains(active);
	}

	private _syncValue(): void {
		const commandValue = normalizeCommandValue(this.get('value'));
		const value = this._valueForDisplay(commandValue);
		const displayHref = splitHrefForQueryParametersField(value.href);
		const shouldSelectUrl =
			this.isOpen() &&
			this._urlInput &&
			(this._selectUrlOnNextValueSync ||
				(typeof document !== 'undefined' && document.activeElement === this._urlInput));
		this._syncingValue = true;
		if (this._urlInput) this._urlInput.value = displayHref.href ?? '';
		if (this._queryParametersInput) this._queryParametersInput.value = displayHref.queryParameters;
		for (const decorator of this._manualDecorators) {
			const input = this._manualInputs.get(decorator.id);
			if (input) {
				input.checked = Boolean(value.decorators?.[decorator.id] ?? decorator.defaultValue);
				syncManualInputStateAttributes(input);
			}
		}
		this._syncUnlinkVisibility(commandValue);
		this._syncingValue = false;
		if (shouldSelectUrl && this._urlInput?.value) {
			this._focusAndSelectUrlInput();
			this._selectUrlOnNextValueSync = false;
		}
	}

	private _syncUnlinkVisibility(commandValue = normalizeCommandValue(this.get('value'))): void {
		if (!this._unlinkButton) return;
		this._unlinkButton.hidden = !commandValue.href;
		this._unlinkButton.style.display = commandValue.href ? '' : 'none';
	}

	private _rememberDraft(): void {
		if (this._syncingValue || !this._urlInput) return;
		this._draftBaseValue ??= normalizeCommandValue(this.get('value'));
		const decorators: Record<string, boolean> = {};
		for (const [id, input] of this._manualInputs) decorators[id] = input.checked;
		this._draftValue = {
			href: this._composeInputHrefForExecute() || null,
			decorators,
		};
	}

	private _clearDraft(): void {
		this._draftValue = null;
		this._draftBaseValue = null;
	}

	private _valueForDisplay(commandValue: LinkCommandValue): LinkCommandValue {
		if (!this.isOpen() || !this._draftValue || !this._draftBaseValue) return commandValue;
		if (sameLinkCommandValue(commandValue, this._draftBaseValue)) return this._draftValue;
		this._clearDraft();
		return commandValue;
	}

	private _focusAndSelectUrlInput(): void {
		const input = this._urlInput;
		if (!input) return;
		input.focus();
		input.select();
		input.setSelectionRange(0, input.value.length);
	}

	private _composeInputHrefForExecute(): string {
		return composeHrefWithQueryParameters(
			this._urlInput?.value.trim() ?? '',
			this._queryParametersInput?.value.trim() ?? '',
		);
	}

	private _syncBookmarks(): void {
		const select = this._bookmarkSelect;
		if (!select) return;
		select.innerHTML = '';
		const empty = document.createElement('option');
		empty.value = '';
		empty.textContent = this._t('None');
		select.append(empty);
		for (const id of this._bookmarks) {
			const option = document.createElement('option');
			option.value = id;
			option.textContent = id;
			select.append(option);
		}
		select.disabled = this._bookmarks.length === 0;
	}

	private async _loadLinkList(): Promise<void> {
		const source = this._linkListSource;
		if (!source || !this._linkListSelect) return;
		const token = ++this._linkListLoadToken;
		this._linkListSelect.disabled = true;
		try {
			const value = typeof source === 'function' ? await source() : source;
			if (token !== this._linkListLoadToken || this.isDestroyed) return;
			this._syncLinkList(normalizeLinkListItems(value));
		} catch (error) {
			if (token !== this._linkListLoadToken || this.isDestroyed) return;
			this._syncLinkList([]);
			this.fire('linkListError', error);
		}
	}

	private _syncLinkList(items: readonly NormalizedLinkListItem[]): void {
		const select = this._linkListSelect;
		if (!select) return;
		select.replaceChildren();
		const none = document.createElement('option');
		none.value = '';
		none.textContent = this._t('None');
		select.append(none);
		for (const item of items) {
			const option = document.createElement('option');
			option.value = item.href ?? '';
			option.textContent = `${'↳ '.repeat(item.depth)}${item.title}`;
			option.disabled = item.href === null;
			select.append(option);
		}
		select.disabled = !items.some(item => item.href !== null);
	}

	private async _uploadSelectedDocument(): Promise<void> {
		const input = this._uploadInput;
		const options = this._documentUpload;
		const file = input?.files?.[0];
		if (!input || !options || !file) return;

		const validationError = validateDocumentUpload(file, options);
		if (validationError) {
			this._setUploadStatus(validationError);
			input.value = '';
			return;
		}

		this._uploadController?.abort();
		const controller = new AbortController();
		this._uploadController = controller;
		this._setUploadBusy(true);
		this._setUploadStatus(this._t('Uploading'));

		try {
			const result = await options.handler(file, {
				signal: controller.signal,
				reportProgress: (loaded, total) => {
					if (controller.signal.aborted) return;
					const percentage =
						typeof total === 'number' && total > 0
							? Math.max(0, Math.min(100, Math.round((loaded / total) * 100)))
							: null;
					this._setUploadStatus(
						percentage === null ? this._t('Uploading') : `${this._t('Uploading')} ${percentage}%`,
					);
				},
			});
			if (controller.signal.aborted || this.isDestroyed) return;
			const url = normalizeUploadedDocumentUrl(result);
			if (!url) throw new Error('Document upload handler returned an invalid URL');
			if (this._urlInput) {
				this._urlInput.value = url;
				this._rememberDraft();
			}
			this._setUploadStatus(this._t('Upload complete'));
			this.fire('uploadComplete', { file, url });
		} catch (error) {
			if (controller.signal.aborted || this.isDestroyed) return;
			this._setUploadStatus(uploadErrorMessage(error, this._t('Upload failed')));
			this.fire('uploadError', error);
		} finally {
			if (this._uploadController === controller) {
				this._uploadController = null;
				this._setUploadBusy(false);
			}
		}
	}

	private _setUploadBusy(busy: boolean): void {
		if (this._uploadInput) this._uploadInput.disabled = busy || !Boolean(this.get('isEnabled'));
		if (this._applyButton) this._applyButton.disabled = busy || !Boolean(this.get('isEnabled'));
	}

	private _setUploadStatus(message: string): void {
		if (this._uploadStatus) this._uploadStatus.textContent = message;
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
		if (isOpen && this._shouldPortalPanel()) this._portalPanelToDocument();
		else this._restorePanelToHost();
		if (typeof document !== 'undefined') {
			if (isOpen) document.addEventListener('mousedown', this._onDocumentMouseDown, true);
			else document.removeEventListener('mousedown', this._onDocumentMouseDown, true);
		}
	}

	private _shouldPortalPanel(): boolean {
		if (!this.element || typeof window === 'undefined') return false;
		let ancestor = this.element.parentElement;
		while (ancestor && ancestor !== document.body) {
			const style = window.getComputedStyle(ancestor);
			if (
				this._hasClippingOverflow(style.overflow) ||
				this._hasClippingOverflow(style.overflowX) ||
				this._hasClippingOverflow(style.overflowY)
			) {
				return true;
			}
			ancestor = ancestor.parentElement;
		}
		return false;
	}

	private _hasClippingOverflow(value: string): boolean {
		return value === 'hidden' || value === 'clip';
	}

	private _portalPanelToDocument(): void {
		if (!this._panel || typeof document === 'undefined') return;
		const portalHost = this._getPortalHost();
		if (this._panel.parentElement !== portalHost) portalHost.appendChild(this._panel);
		this._positionPortalledPanel();
	}

	private _getPortalHost(): HTMLElement {
		return this._getContainingDialogHost() ?? document.body;
	}

	private _getContainingDialogHost(): HTMLElement | null {
		if (!this.element || typeof document === 'undefined') return null;
		let ancestor = this.element.parentElement;
		while (ancestor && ancestor !== document.body) {
			if (isModalDialogHost(ancestor)) return ancestor;
			ancestor = ancestor.parentElement;
		}
		return null;
	}

	private _restorePanelToHost(): void {
		if (!this._panel || !this.element || this._panel.parentElement === this.element) return;
		this.element.appendChild(this._panel);
		Object.assign(this._panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			maxWidth: 'min(90vw, 30rem)',
		});
	}

	private _positionPortalledPanel(): void {
		if (!this._panel || !this._button) return;
		const rect = this._button.getBoundingClientRect();
		const gap = 4;
		const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : Number.POSITIVE_INFINITY;
		const left = Math.max(8, Math.min(rect.left, viewportWidth - this._panel.offsetWidth - 8));
		Object.assign(this._panel.style, {
			position: 'fixed',
			top: `${rect.bottom + gap}px`,
			left: `${left}px`,
			zIndex: '10000',
			maxWidth: 'calc(100vw - 16px)',
		});
	}

	private _t(message: string): string {
		return translate(this, message);
	}
}

function normalizeCommandValue(value: unknown): LinkCommandValue {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return { href: null, decorators: {} };
	const record = value as { readonly href?: unknown; readonly decorators?: unknown };
	const href = typeof record.href === 'string' && record.href ? record.href : null;
	const decorators: Record<string, boolean> = {};
	if (record.decorators && typeof record.decorators === 'object' && !Array.isArray(record.decorators)) {
		for (const [key, enabled] of Object.entries(record.decorators as Record<string, unknown>)) {
			decorators[key] = enabled === true;
		}
	}
	return { href, decorators };
}

function isModalDialogHost(element: HTMLElement): boolean {
	return (
		element.tagName === 'DIALOG' ||
		element.getAttribute('role') === 'dialog' ||
		element.classList.contains('modal')
	);
}

function normalizeQueryParametersFieldConfig(
	config: boolean | LinkQueryParametersFieldConfig | undefined,
): LinkQueryParametersFieldConfig | null {
	if (config === true) return {};
	if (!config || typeof config !== 'object' || Array.isArray(config)) return null;
	return config;
}

function normalizeLinkListSource(source: LinkListSource | undefined): LinkListSource | null {
	return Array.isArray(source) || typeof source === 'function' ? source : null;
}

interface NormalizedLinkListItem {
	readonly title: string;
	readonly href: string | null;
	readonly depth: number;
}

function normalizeLinkListItems(value: unknown): NormalizedLinkListItem[] {
	if (!Array.isArray(value)) return [];
	const items: NormalizedLinkListItem[] = [];
	const visit = (candidates: readonly unknown[], depth: number, ancestors: ReadonlySet<object>): void => {
		for (const candidate of candidates) {
			if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
			if (ancestors.has(candidate)) continue;
			const record = candidate as {
				readonly title?: unknown;
				readonly href?: unknown;
				readonly value?: unknown;
				readonly children?: unknown;
			};
			const title = typeof record.title === 'string' ? record.title.trim() : '';
			const rawHref = typeof record.href === 'string' ? record.href : record.value;
			const href = typeof rawHref === 'string' && rawHref.trim() ? rawHref.trim() : null;
			const children = Array.isArray(record.children) ? record.children : [];
			if (title && (href || children.length)) items.push({ title, href, depth });
			if (children.length) {
				const nextAncestors = new Set(ancestors);
				nextAncestors.add(candidate);
				visit(children, depth + 1, nextAncestors);
			}
		}
	};
	visit(value, 0, new Set());
	return items;
}

function normalizeDocumentUploadOptions(
	options: LinkDocumentUploadOptions | undefined,
): LinkDocumentUploadOptions | null {
	if (!options || typeof options.handler !== 'function') return null;
	return {
		handler: options.handler,
		accept: normalizeAcceptTokens(options.accept),
		maxBytes:
			typeof options.maxBytes === 'number' && Number.isFinite(options.maxBytes) && options.maxBytes > 0
				? Math.floor(options.maxBytes)
				: undefined,
	};
}

function normalizeAcceptTokens(value: string | readonly string[] | undefined): string[] {
	const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
	return [...new Set(raw.map(token => token.trim().toLowerCase()).filter(Boolean))];
}

function validateDocumentUpload(file: File, options: LinkDocumentUploadOptions): string | null {
	if (typeof options.maxBytes === 'number' && file.size > options.maxBytes) {
		return `File exceeds the ${options.maxBytes} byte upload limit`;
	}
	const accepted = normalizeAcceptTokens(options.accept);
	if (!accepted.length || accepted.some(token => fileMatchesAcceptToken(file, token))) return null;
	return 'Unsupported document type';
}

function fileMatchesAcceptToken(file: File, token: string): boolean {
	const type = file.type.toLowerCase();
	if (token.startsWith('.')) return file.name.toLowerCase().endsWith(token);
	if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
	return type === token;
}

function normalizeUploadedDocumentUrl(value: unknown): string | null {
	const raw =
		typeof value === 'string'
			? value
			: value && typeof value === 'object' && !Array.isArray(value)
				? (value as { readonly url?: unknown }).url
				: null;
	return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function uploadErrorMessage(error: unknown, fallback: string): string {
	if (error instanceof Error && error.message.trim()) return error.message.trim();
	return fallback;
}

function splitHrefForQueryParametersField(href: string | null): { href: string | null; queryParameters: string } {
	if (!href) return { href: null, queryParameters: '' };
	const firstQuery = href.indexOf('?');
	const firstHash = href.indexOf('#');
	if (firstQuery === -1 && firstHash === -1) return { href, queryParameters: '' };
	if (firstHash === 0 && firstQuery === -1) return { href, queryParameters: '' };
	const splitAt =
		firstQuery === -1
			? firstHash
			: firstHash === -1
				? firstQuery
				: Math.min(firstQuery, firstHash);
	return {
		href: href.slice(0, splitAt),
		queryParameters: href.slice(splitAt),
	};
}

function composeHrefWithQueryParameters(href: string, queryParameters: string): string {
	if (!href || !queryParameters) return href;
	if (queryParameters.startsWith('?') || queryParameters.startsWith('#')) return `${href}${queryParameters}`;
	if (queryParameters.startsWith('&')) return `${href}${href.includes('?') ? '' : '?'}${queryParameters.slice(1)}`;
	return `${href}${href.includes('?') ? '&' : '?'}${queryParameters}`;
}

function sameLinkCommandValue(left: LinkCommandValue, right: LinkCommandValue): boolean {
	if (left.href !== right.href) return false;
	const keys = new Set([...Object.keys(left.decorators), ...Object.keys(right.decorators)]);
	for (const key of keys) {
		if (Boolean(left.decorators[key]) !== Boolean(right.decorators[key])) return false;
	}
	return true;
}

function syncManualInputStateAttributes(input: HTMLInputElement): void {
	const value = String(input.checked);
	input.setAttribute('aria-pressed', value);
	input.setAttribute('aria-checked', value);
}

function styleLinkDialogLabel(label: HTMLLabelElement): void {
	Object.assign(label.style, {
		minWidth: '0px',
		maxWidth: '12rem',
		overflowWrap: 'anywhere',
		wordBreak: 'break-word',
	});
}

function selectAllTextControlOnShortcut(event: KeyboardEvent): boolean {
	if (!isSelectAllShortcut(event)) return false;
	const target = event.target;
	if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return false;
	if (target instanceof HTMLInputElement && !isSelectableInputType(target.type)) return false;
	event.preventDefault();
	event.stopPropagation();
	target.focus();
	target.select();
	target.setSelectionRange(0, target.value.length);
	return true;
}

function isSelectAllShortcut(event: KeyboardEvent): boolean {
	return (
		(event.ctrlKey || event.metaKey) &&
		!event.altKey &&
		!event.shiftKey &&
		typeof event.key === 'string' &&
		event.key.toLowerCase() === 'a'
	);
}

function isSelectableInputType(type: string): boolean {
	return ['text', 'search', 'url', 'tel', 'email', 'password'].includes(type);
}
