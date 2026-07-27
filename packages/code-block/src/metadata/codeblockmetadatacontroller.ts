// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE, CODE_BLOCK_DATA_TITLE_ATTRIBUTE } from '../constants.js';
import { readCodeBlockMetadataOptions } from './codeblockmetadataoptions.js';
import {
	countCodeLines,
	formatCodeBlockCopyText,
	normalizeCodeBlockLineNumbers,
	normalizeCodeBlockTitle,
} from './codeblockmetadatautils.js';
import {
	CODE_BLOCK_METADATA_COPY_BUTTON_CLASS,
	CODE_BLOCK_METADATA_ENTRY_CLASS,
	CODE_BLOCK_METADATA_LAYER_CLASS,
	CODE_BLOCK_METADATA_LINE_NUMBER_CLASS,
	CODE_BLOCK_METADATA_LINE_NUMBERS_CLASS,
	CODE_BLOCK_METADATA_TITLE_CLASS,
} from './constants.js';
import { resolveCodeBlockEditableHost } from './editablehost.js';

interface LayerHostState {
	readonly element: HTMLElement;
	readonly previousPosition: string;
}

/** Renders title, copy, and line-number affordances outside editable code text. */
export default class CodeBlockMetadataController {
	private _layer: HTMLElement | null = null;
	private _layerHostState: LayerHostState | null = null;
	private _refreshScheduled = false;
	private _window: Window | null = null;
	private readonly _scheduleRefreshBound = (): void => this.scheduleRefresh();

	constructor(private readonly _editor: Editor) {}

	scheduleRefresh(): void {
		if (this._refreshScheduled) return;
		this._refreshScheduled = true;
		queueMicrotask(() => {
			this._refreshScheduled = false;
			this.refresh();
		});
	}

	refresh(): void {
		const host = resolveCodeBlockEditableHost(this._editor);
		if (!host) {
			this._removeLayer();
			return;
		}

		const blocks = [...host.querySelectorAll<HTMLElement>('pre.editor-code-block')];
		if (!blocks.some(block => this._shouldRenderEntry(block))) {
			this._removeLayer();
			return;
		}

		const layer = this._ensureLayer(host);
		this._syncLayerBounds(host, layer);
		layer.replaceChildren(
			...blocks.filter(block => this._shouldRenderEntry(block)).map(block => this._entry(host, block)),
		);
	}

	destroy(): void {
		this._removeLayer();
	}

	private _shouldRenderEntry(block: HTMLElement): boolean {
		const options = readCodeBlockMetadataOptions(this._editor);
		return (
			options.copyEnabled ||
			!!normalizeCodeBlockTitle(block.getAttribute(CODE_BLOCK_DATA_TITLE_ATTRIBUTE)) ||
			normalizeCodeBlockLineNumbers(block.getAttribute(CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE))
		);
	}

	private _ensureLayer(host: HTMLElement): HTMLElement {
		const container = host.parentElement ?? host;
		if (this._layer?.isConnected && this._layer.parentElement === container) {
			return this._layer;
		}
		this._removeLayer();
		this._prepareLayerHost(container);

		const layer = host.ownerDocument.createElement('div');
		layer.className = CODE_BLOCK_METADATA_LAYER_CLASS;
		layer.setAttribute('aria-hidden', 'false');
		layer.setAttribute('contenteditable', 'false');
		container.append(layer);
		this._layer = layer;
		this._listenToWindow(host.ownerDocument.defaultView);
		return layer;
	}

	private _prepareLayerHost(container: HTMLElement): void {
		if (this._layerHostState?.element === container) return;
		const view = container.ownerDocument.defaultView;
		const position = view?.getComputedStyle(container).position ?? container.style.position;
		if (position !== 'static' && position !== '') {
			this._layerHostState = null;
			return;
		}
		this._layerHostState = { element: container, previousPosition: container.style.position };
		container.style.position = 'relative';
	}

	private _listenToWindow(win: Window | null): void {
		if (this._window === win) return;
		this._window?.removeEventListener('resize', this._scheduleRefreshBound);
		this._window?.removeEventListener('scroll', this._scheduleRefreshBound, true);
		this._window = win;
		this._window?.addEventListener('resize', this._scheduleRefreshBound, { passive: true });
		this._window?.addEventListener('scroll', this._scheduleRefreshBound, { passive: true, capture: true });
	}

	private _syncLayerBounds(host: HTMLElement, layer: HTMLElement): void {
		const container = layer.parentElement;
		if (!container || container === host) {
			layer.style.left = '0px';
			layer.style.top = '0px';
			layer.style.width = `${Math.max(host.scrollWidth, host.clientWidth)}px`;
			layer.style.height = `${Math.max(host.scrollHeight, host.clientHeight)}px`;
			return;
		}

		const hostRect = host.getBoundingClientRect();
		const containerRect = container.getBoundingClientRect();
		layer.style.left = `${hostRect.left - containerRect.left + container.scrollLeft}px`;
		layer.style.top = `${hostRect.top - containerRect.top + container.scrollTop}px`;
		layer.style.width = `${Math.max(host.scrollWidth, hostRect.width)}px`;
		layer.style.height = `${Math.max(host.scrollHeight, hostRect.height)}px`;
	}

	private _entry(host: HTMLElement, block: HTMLElement): HTMLElement {
		const entry = host.ownerDocument.createElement('div');
		const title = normalizeCodeBlockTitle(block.getAttribute(CODE_BLOCK_DATA_TITLE_ATTRIBUTE));
		const hasLineNumbers = normalizeCodeBlockLineNumbers(
			block.getAttribute(CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE),
		);
		const blockRect = block.getBoundingClientRect();
		const hostRect = host.getBoundingClientRect();

		entry.className = CODE_BLOCK_METADATA_ENTRY_CLASS;
		entry.dataset.hasTitle = title ? 'true' : 'false';
		entry.style.left = `${blockRect.left - hostRect.left + host.scrollLeft}px`;
		entry.style.top = `${blockRect.top - hostRect.top + host.scrollTop}px`;
		entry.style.width = `${blockRect.width}px`;
		entry.style.height = `${blockRect.height}px`;

		if (title) entry.append(this._title(host, title));
		if (readCodeBlockMetadataOptions(this._editor).copyEnabled) entry.append(this._copyButton(host, block, title));
		if (hasLineNumbers) entry.append(this._lineNumbers(host, block.textContent ?? ''));

		return entry;
	}

	private _title(host: HTMLElement, title: string): HTMLElement {
		const element = host.ownerDocument.createElement('div');
		element.className = CODE_BLOCK_METADATA_TITLE_CLASS;
		element.textContent = title;
		element.title = title;
		element.setAttribute('aria-hidden', 'true');
		return element;
	}

	private _copyButton(host: HTMLElement, block: HTMLElement, title: string | null): HTMLButtonElement {
		const button = host.ownerDocument.createElement('button');
		button.type = 'button';
		button.className = CODE_BLOCK_METADATA_COPY_BUTTON_CLASS;
		button.textContent = 'Copy';
		button.setAttribute('aria-label', title ? `Copy code block: ${title}` : 'Copy code block');
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			void this._copyCode(button, block, title);
		});
		return button;
	}

	private _lineNumbers(host: HTMLElement, text: string): HTMLOListElement {
		const list = host.ownerDocument.createElement('ol');
		list.className = CODE_BLOCK_METADATA_LINE_NUMBERS_CLASS;
		list.setAttribute('aria-hidden', 'true');
		for (let index = 1; index <= countCodeLines(text); index++) {
			const item = host.ownerDocument.createElement('li');
			item.className = CODE_BLOCK_METADATA_LINE_NUMBER_CLASS;
			item.textContent = String(index);
			list.append(item);
		}
		return list;
	}

	private async _copyCode(button: HTMLButtonElement, block: HTMLElement, title: string | null): Promise<void> {
		const options = readCodeBlockMetadataOptions(this._editor);
		const text = formatCodeBlockCopyText(block.textContent ?? '', {
			title: title ?? undefined,
			includeTitle: options.copyIncludeTitle,
		});
		button.dispatchEvent(
			new CustomEvent('editor-code-block-copy', {
				bubbles: true,
				detail: { text },
			}),
		);
		try {
			await writeClipboardText(button.ownerDocument, text);
			this._setCopiedState(button, true);
		} catch {
			this._setCopiedState(button, false);
		}
	}

	private _setCopiedState(button: HTMLButtonElement, copied: boolean): void {
		button.textContent = copied ? 'Copied' : 'Copy failed';
		button.dataset.state = copied ? 'copied' : 'error';
		const win = button.ownerDocument.defaultView;
		win?.setTimeout(() => {
			if (!button.isConnected) return;
			button.textContent = 'Copy';
			button.dataset.state = '';
		}, 1200);
	}

	private _removeLayer(): void {
		this._layer?.remove();
		this._layer = null;
		this._window?.removeEventListener('resize', this._scheduleRefreshBound);
		this._window?.removeEventListener('scroll', this._scheduleRefreshBound, true);
		this._window = null;
		if (this._layerHostState) {
			this._layerHostState.element.style.position = this._layerHostState.previousPosition;
			this._layerHostState = null;
		}
	}
}

async function writeClipboardText(doc: Document, text: string): Promise<void> {
	const clipboard = doc.defaultView?.navigator.clipboard;
	if (clipboard?.writeText) {
		await clipboard.writeText(text);
		return;
	}

	const textarea = doc.createElement('textarea');
	textarea.value = text;
	textarea.setAttribute('readonly', 'true');
	Object.assign(textarea.style, {
		position: 'fixed',
		left: '-9999px',
		top: '0',
		opacity: '0',
	});
	doc.body.append(textarea);
	textarea.select();
	const copied = doc.execCommand?.('copy') === true;
	textarea.remove();
	if (!copied) throw new Error('clipboard write failed');
}
