// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';
import type { FindCommandValue } from './findcommand.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M13 13l4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

export interface FindAndReplaceExecuteValue {
	readonly query: string;
	readonly replacement: string;
	readonly matchCase: boolean;
	readonly wholeWord: boolean;
	readonly useRegex: boolean;
}

/** Compact toolbar balloon for find/replace controls. */
export default class FindAndReplaceFormView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _findInput: HTMLInputElement | null = null;
	private _replaceInput: HTMLInputElement | null = null;
	private _matchCaseInput: HTMLInputElement | null = null;
	private _wholeWordInput: HTMLInputElement | null = null;
	private _regexInput: HTMLInputElement | null = null;
	private _status: HTMLElement | null = null;
	private _replaceButton: HTMLButtonElement | null = null;
	private _replaceAllButton: HTMLButtonElement | null = null;
	private _dragState: { readonly offsetX: number; readonly offsetY: number } | null = null;
	private _dragSelectionLock: { readonly body: string; readonly documentElement: string } | null = null;

	private readonly _onDocumentMouseMove = (event: MouseEvent): void => {
		if (!this._dragState || !this._panel) return;
		this._movePanelTo(event.clientX - this._dragState.offsetX, event.clientY - this._dragState.offsetY);
	};

	private readonly _onDocumentMouseUp = (): void => {
		this._stopDragging();
	};

	constructor(locale: Locale | undefined) {
		super();
		this.set({
			locale,
			label: 'Find and replace',
			isEnabled: true,
			isReplaceEnabled: false,
			isReplaceAllEnabled: false,
			value: {
				query: '',
				replacement: '',
				matchCase: false,
				wholeWord: false,
				useRegex: false,
				matchCount: 0,
				activeIndex: -1,
			},
		});
		this.on('change:value', () => this._syncValue());
		this.on('change:isReplaceEnabled', () => this._syncCommandState());
		this.on('change:isReplaceAllEnabled', () => this._syncCommandState());
	}

	override focus(): void {
		this._findInput?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._syncValue();
		this.fire('open');
		this._findInput?.focus();
		this._findInput?.select();
	}

	prefillFindText(text: string): void {
		if (!this._findInput) return;
		this._findInput.value = text;
	}

	close(): void {
		this._setPanelOpen(false);
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	getFormValues(): FindAndReplaceExecuteValue {
		return {
			query: this._findInput?.value ?? '',
			replacement: this._replaceInput?.value ?? '',
			matchCase: Boolean(this._matchCaseInput?.checked),
			wholeWord: Boolean(this._wholeWordInput?.checked),
			useRegex: Boolean(this._regexInput?.checked),
		};
	}

	override destroy(): void {
		this._stopDragging();
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-find-and-replace';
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
		button.setAttribute('aria-label', 'Find and replace');
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel('Find and replace')}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (this.isOpen()) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-find-and-replace__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'fixed',
			top: '0',
			left: '0',
			zIndex: '1000',
			display: 'none',
			gridTemplateColumns: 'auto minmax(12rem, 18rem)',
			gap: '0.35rem 0.5rem',
			alignItems: 'center',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
			minWidth: '18rem',
			outline: 'none',
		});

		const header = document.createElement('span');
		header.className = 'ck-find-and-replace__header';
		Object.assign(header.style, {
			gridColumn: '1 / span 2',
			display: 'flex',
			alignItems: 'center',
			gap: '0.5rem',
			padding: '0 0 0.25rem',
			outline: 'none',
		});

		const dragHandle = document.createElement('div');
		dragHandle.className = 'ck-find-and-replace__drag-handle';
		dragHandle.textContent = 'Find and replace';
		dragHandle.setAttribute('role', 'presentation');
		Object.assign(dragHandle.style, {
			flex: '1 1 auto',
			cursor: 'move',
			userSelect: 'none',
			fontWeight: '600',
			minWidth: '0',
			outline: 'none',
		});
		dragHandle.addEventListener('mousedown', event => this._startDragging(event));

		const closeButton = actionButton('Close find and replace', () => this.close());
		closeButton.className = 'ck ck-find-and-replace__close';
		closeButton.textContent = '×';
		closeButton.title = 'Close find and replace';
		Object.assign(closeButton.style, {
			width: '1.8rem',
			padding: '0',
			fontSize: '1.2rem',
			lineHeight: '1',
		});
		header.append(dragHandle, closeButton);

		const findLabel = document.createElement('label');
		findLabel.textContent = 'Find';
		const findInput = document.createElement('input');
		findInput.type = 'text';
		findInput.placeholder = 'Search text';
		findInput.setAttribute('aria-label', 'Find text');
		Object.assign(findInput.style, inputStyles());
		findInput.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				this.fire('find');
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		const replaceLabel = document.createElement('label');
		replaceLabel.textContent = 'Replace';
		const replaceInput = document.createElement('input');
		replaceInput.type = 'text';
		replaceInput.placeholder = 'Replacement';
		replaceInput.setAttribute('aria-label', 'Replacement text');
		Object.assign(replaceInput.style, inputStyles());
		replaceInput.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				if (this._canReplace()) this.fire('replace');
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		const options = document.createElement('span');
		options.style.gridColumn = '1 / span 2';
		options.style.display = 'flex';
		options.style.flexWrap = 'wrap';
		options.style.gap = '0.5rem 0.75rem';
		const matchCase = createCheckbox('Match case');
		const wholeWord = createCheckbox('Whole words');
		const useRegex = createCheckbox('Regex');
		options.append(matchCase.label, wholeWord.label, useRegex.label);

		const status = document.createElement('div');
		status.style.gridColumn = '1 / span 2';
		status.style.fontSize = '12px';
		status.style.color = '#555';
		status.textContent = 'No matches';

		const actions = document.createElement('span');
		actions.style.gridColumn = '1 / span 2';
		actions.style.display = 'flex';
		actions.style.flexWrap = 'wrap';
		actions.style.gap = '0.35rem';
		const replaceButton = actionButton('Replace', () => this.fire('replace'));
		const replaceAllButton = actionButton('Replace all', () => this.fire('replaceAll'));
		actions.append(
			actionButton('Find', () => this.fire('find')),
			actionButton('Previous', () => this.fire('findPrevious')),
			actionButton('Next', () => this.fire('findNext')),
			replaceButton,
			replaceAllButton,
		);

		panel.append(header, findLabel, findInput, replaceLabel, replaceInput, options, status, actions);
		host.append(button, panel);

		this._button = button;
		this._panel = panel;
		this._findInput = findInput;
		this._replaceInput = replaceInput;
		this._matchCaseInput = matchCase.input;
		this._wholeWordInput = wholeWord.input;
		this._regexInput = useRegex.input;
		this._status = status;
		this._replaceButton = replaceButton;
		this._replaceAllButton = replaceAllButton;
		this._syncValue();
		this._syncCommandState();
		return host;
	}

	private _syncValue(): void {
		const value = this.get('value') as FindCommandValue & { replacement?: string };
		if (this._findInput && document.activeElement !== this._findInput) {
			this._findInput.value = value?.query ?? '';
		}
		if (this._replaceInput && document.activeElement !== this._replaceInput) {
			this._replaceInput.value = value?.replacement ?? '';
		}
		if (this._matchCaseInput) this._matchCaseInput.checked = Boolean(value?.matchCase);
		if (this._wholeWordInput) this._wholeWordInput.checked = Boolean(value?.wholeWord);
		if (this._regexInput) this._regexInput.checked = Boolean(value?.useRegex);
		if (this._status) {
			const count = value?.matchCount ?? 0;
			if (count === 0) this._status.textContent = 'No matches';
			else {
				const active = (value?.activeIndex ?? -1) + 1;
				this._status.textContent = `${active} of ${count}`;
			}
		}
		this._syncCommandState();
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
		if (isOpen) this._positionPanel();
	}

	private _positionPanel(): void {
		if (!this._button || !this._panel) return;
		const buttonRect = this._button.getBoundingClientRect();
		const margin = 8;
		const gap = 4;
		const panelWidth = this._panel.offsetWidth || 288;
		const panelHeight = this._panel.offsetHeight || 0;
		const maxLeft = Math.max(margin, window.innerWidth - panelWidth - margin);
		const left = Math.min(Math.max(buttonRect.left, margin), maxLeft);
		let top = buttonRect.bottom + gap;
		if (panelHeight > 0 && top + panelHeight > window.innerHeight - margin) {
			top = Math.max(margin, buttonRect.top - panelHeight - gap);
		}
		this._panel.style.left = `${left}px`;
		this._panel.style.top = `${top}px`;
	}

	private _canReplace(): boolean {
		return Boolean(this.get('isReplaceEnabled'));
	}

	private _syncCommandState(): void {
		const replaceEnabled = Boolean(this.get('isReplaceEnabled'));
		const replaceAllEnabled = Boolean(this.get('isReplaceAllEnabled'));
		if (this._replaceInput) {
			this._replaceInput.disabled = false;
			this._replaceInput.setAttribute('aria-disabled', 'false');
		}
		setActionButtonEnabled(this._replaceButton, replaceEnabled);
		setActionButtonEnabled(this._replaceAllButton, replaceAllEnabled);
	}

	private _startDragging(event: MouseEvent): void {
		if (event.button !== 0 || !this._panel) return;
		event.preventDefault();
		const left = parseCssPixel(this._panel.style.left) ?? this._panel.getBoundingClientRect().left;
		const top = parseCssPixel(this._panel.style.top) ?? this._panel.getBoundingClientRect().top;
		this._dragState = {
			offsetX: event.clientX - left,
			offsetY: event.clientY - top,
		};
		this._lockDocumentSelection();
		const doc = this._panel.ownerDocument;
		doc.addEventListener('mousemove', this._onDocumentMouseMove);
		doc.addEventListener('mouseup', this._onDocumentMouseUp);
	}

	private _stopDragging(): void {
		const doc = this._panel?.ownerDocument ?? document;
		doc.removeEventListener('mousemove', this._onDocumentMouseMove);
		doc.removeEventListener('mouseup', this._onDocumentMouseUp);
		this._unlockDocumentSelection();
		this._dragState = null;
	}

	private _movePanelTo(left: number, top: number): void {
		if (!this._panel) return;
		const margin = 8;
		const panelWidth = this._panel.offsetWidth || this._panel.getBoundingClientRect().width || 288;
		const panelHeight = this._panel.offsetHeight || this._panel.getBoundingClientRect().height || 160;
		const maxLeft = Math.max(margin, window.innerWidth - panelWidth - margin);
		const maxTop = Math.max(margin, window.innerHeight - panelHeight - margin);
		const clampedLeft = Math.min(Math.max(left, margin), maxLeft);
		const clampedTop = Math.min(Math.max(top, margin), maxTop);
		this._panel.style.left = `${clampedLeft}px`;
		this._panel.style.top = `${clampedTop}px`;
	}

	private _lockDocumentSelection(): void {
		if (this._dragSelectionLock || !this._panel) return;
		const doc = this._panel.ownerDocument;
		this._dragSelectionLock = {
			body: doc.body?.style.userSelect ?? '',
			documentElement: doc.documentElement.style.userSelect,
		};
		if (doc.body) doc.body.style.userSelect = 'none';
		doc.documentElement.style.userSelect = 'none';
	}

	private _unlockDocumentSelection(): void {
		if (!this._dragSelectionLock || !this._panel) return;
		const doc = this._panel.ownerDocument;
		if (doc.body) doc.body.style.userSelect = this._dragSelectionLock.body;
		doc.documentElement.style.userSelect = this._dragSelectionLock.documentElement;
		this._dragSelectionLock = null;
	}
}

function createCheckbox(labelText: string): { label: HTMLLabelElement; input: HTMLInputElement } {
	const label = document.createElement('label');
	label.style.display = 'inline-flex';
	label.style.alignItems = 'center';
	label.style.gap = '0.25rem';
	const input = document.createElement('input');
	input.type = 'checkbox';
	input.setAttribute('aria-label', labelText);
	label.append(input, document.createTextNode(labelText));
	return { label, input };
}

function actionButton(text: string, onClick: () => void): HTMLButtonElement {
	const button = document.createElement('button');
	button.type = 'button';
	button.textContent = text;
	button.setAttribute('aria-label', text);
	Object.assign(button.style, {
		height: '1.8rem',
		padding: '0 0.5rem',
		border: '1px solid #ccced1',
		borderRadius: '2px',
		background: '#fff',
		cursor: 'pointer',
	});
	button.addEventListener('click', event => {
		event.preventDefault();
		if (button.disabled) return;
		onClick();
	});
	return button;
}

function inputStyles(): Partial<CSSStyleDeclaration> {
	return { width: '100%', height: '1.8rem', boxSizing: 'border-box' };
}

function setActionButtonEnabled(button: HTMLButtonElement | null, isEnabled: boolean): void {
	if (!button) return;
	button.disabled = !isEnabled;
	button.setAttribute('aria-disabled', String(!isEnabled));
	button.style.opacity = isEnabled ? '1' : '0.55';
	button.style.cursor = isEnabled ? 'pointer' : 'not-allowed';
}

function parseCssPixel(value: string): number | null {
	const parsed = Number.parseFloat(value);
	return Number.isFinite(parsed) ? parsed : null;
}
