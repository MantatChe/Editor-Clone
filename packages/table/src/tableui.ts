// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { uid, type Locale } from '@editor-clone/utils';
import {
	ButtonView,
	View,
	applyCompactToolbarButtonStyles,
	applyUiLanguageAttributes,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
	translate,
} from '@editor-clone/ui';
import { getEditorUI } from '@editor-clone/paragraph';
import {
	CAPTION_ICON_SVG,
	CELL_PROPERTIES_ICON_SVG,
	DELETE_COLUMN_ICON_SVG,
	DELETE_ROW_ICON_SVG,
	INSERT_COLUMN_LEFT_ICON_SVG,
	INSERT_COLUMN_RIGHT_ICON_SVG,
	INSERT_ROW_BELOW_ICON_SVG,
	LAYOUT_TABLE_ICON_SVG,
	MERGE_CELLS_ICON_SVG,
	RESIZE_COLUMN_ICON_SVG,
	SPLIT_CELL_ICON_SVG,
	TABLE_ICON_SVG,
	TABLE_PROPERTIES_ICON_SVG,
} from './tableicons.js';
import TableEditing from './tableediting.js';
import { normalizeCssLength, normalizePositiveCssLength } from './styleutils.js';
import type {
	CellPropertiesOptions,
	InsertTableOptions,
	ResizeColumnOptions,
	TablePropertiesOptions,
	ToggleCaptionOptions,
} from './tablecommands.js';

/** Registers compact table toolbar controls. */
export default class TableUI extends Plugin {
	static override readonly pluginName = 'TableUI';
	static override readonly requires = [TableEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		this._formButton<InsertTableOptions>(
			'insertTable',
			'Insert table',
			TABLE_ICON_SVG,
			insertTableDialogConfig,
			value => editor.execute('insertTable', value),
		);
		this._button('insertTableRowBelow', 'Insert row below', INSERT_ROW_BELOW_ICON_SVG, () =>
			editor.execute('insertTableRowBelow'),
		);
		this._button('insertTableColumnLeft', 'Insert column left', INSERT_COLUMN_LEFT_ICON_SVG, () =>
			editor.execute('insertTableColumnLeft'),
		);
		this._button('insertTableColumnRight', 'Insert column right', INSERT_COLUMN_RIGHT_ICON_SVG, () =>
			editor.execute('insertTableColumnRight'),
		);
		this._button('deleteTableRow', 'Delete row', DELETE_ROW_ICON_SVG, () => editor.execute('deleteTableRow'));
		this._button('deleteTableColumn', 'Delete column', DELETE_COLUMN_ICON_SVG, () =>
			editor.execute('deleteTableColumn'),
		);
		this._button('deleteTable', 'Delete table', DELETE_ROW_ICON_SVG, () => editor.execute('deleteTable'));
		this._button('mergeTableCells', 'Merge cells', MERGE_CELLS_ICON_SVG, () => editor.execute('mergeTableCells'));
		this._button('splitTableCell', 'Split cell', SPLIT_CELL_ICON_SVG, () => editor.execute('splitTableCell'));
		this._formButton<TablePropertiesOptions>(
			'tableProperties',
			'Table properties',
			TABLE_PROPERTIES_ICON_SVG,
			tablePropertiesDialogConfig,
			value => editor.execute('tableProperties', value),
		);
		this._formButton<CellPropertiesOptions>(
			'cellProperties',
			'Cell properties',
			CELL_PROPERTIES_ICON_SVG,
			cellPropertiesDialogConfig,
			value => editor.execute('cellProperties', value),
		);
		this._formButton<ResizeColumnOptions>(
			'resizeTableColumn',
			'Resize column',
			RESIZE_COLUMN_ICON_SVG,
			columnResizeDialogConfig,
			value => editor.execute('resizeTableColumn', value),
		);
		this._formButton<ToggleCaptionOptions>(
			'toggleTableCaption',
			'Table caption',
			CAPTION_ICON_SVG,
			tableCaptionDialogConfig,
			value => editor.execute('toggleTableCaption', value),
		);
		this._button(
			'layoutTable',
			'Layout table',
			LAYOUT_TABLE_ICON_SVG,
			() => editor.execute('tableProperties', { layout: 'layout', plainOutput: true }),
			{
				isToggleable: true,
				isOn: value => isTableLayoutValue(value),
			},
		);
		this._button('toggleTableHeaderRow', 'Header row', TABLE_PROPERTIES_ICON_SVG, () =>
			editor.execute('toggleTableHeaderRow'),
			{ isToggleable: true },
		);
	}

	private _button(
		name: string,
		label: string,
		icon: string,
		execute: () => void,
		options: TableButtonOptions = {},
	): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const commandName = name === 'layoutTable' ? 'tableProperties' : name;
		const command = editor.commands.get(commandName);
		if (!ui || !command) return;
		ui.componentFactory.add(name, locale => {
			const button = new ButtonView(locale);
			const localizedLabel = translate(locale, label);
			button.set({
				label: localizedLabel,
				icon,
				tooltip: localizedLabel,
				class: 'ck-table-button',
				isToggleable: options.isToggleable === true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			if (options.isToggleable) {
				button.bind('isOn').to(command, 'value', value => (options.isOn ? options.isOn(value) : Boolean(value)));
			}
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				execute();
			});
			return button;
		});
	}

	private _formButton<TPayload>(
		name: string,
		label: string,
		icon: string,
		config: TableFormDialogConfig<TPayload>,
		execute: (value: TPayload) => void,
	): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(name);
		if (!ui || !command) return;
		ui.componentFactory.add(name, locale => {
			const dialog = new TableFormDialogView<TPayload>(locale, { ...config, label, icon });
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value');
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				execute(value as TPayload);
			});
			return dialog;
		});
	}
}

interface TableButtonOptions {
	readonly isToggleable?: boolean;
	readonly isOn?: (value: unknown) => boolean;
}

const INSERT_TABLE_MIN_ROWS = 1;
const INSERT_TABLE_MAX_ROWS = 30;
const INSERT_TABLE_MIN_COLUMNS = 1;
const INSERT_TABLE_MAX_COLUMNS = 20;

const insertTableDialogConfig: TableFormDialogConfig<InsertTableOptions> = {
	hostClass: 'ck-insert-table-dialog',
	applyLabel: 'Insert custom table',
	buttonLabel: 'Insert 2×2 table',
	fields: [
		{
			type: 'text',
			key: 'rows',
			label: 'Rows',
			ariaLabel: 'Table rows',
			placeholder: '1–30',
			defaultValue: '2',
			validate: value => isPositiveIntegerWithin(value, INSERT_TABLE_MIN_ROWS, INSERT_TABLE_MAX_ROWS),
			validationMessage: 'Rows must be a whole number from 1 to 30.',
		},
		{
			type: 'text',
			key: 'columns',
			label: 'Columns',
			ariaLabel: 'Table columns',
			placeholder: '1–20',
			defaultValue: '2',
			validate: value => isPositiveIntegerWithin(value, INSERT_TABLE_MIN_COLUMNS, INSERT_TABLE_MAX_COLUMNS),
			validationMessage: 'Columns must be a whole number from 1 to 20.',
		},
	],
	toPayload: value => ({
		rows: parsePositiveIntegerWithin(value.rows, 2, INSERT_TABLE_MIN_ROWS, INSERT_TABLE_MAX_ROWS),
		columns: parsePositiveIntegerWithin(value.columns, 2, INSERT_TABLE_MIN_COLUMNS, INSERT_TABLE_MAX_COLUMNS),
	}),
};

type TableFormField =
	| {
			readonly type: 'text';
			readonly key: string;
			readonly label: string;
			readonly ariaLabel: string;
			readonly placeholder?: string;
			readonly defaultValue?: string;
			readonly validate?: (value: string) => boolean;
			readonly validationMessage?: string;
	  }
	| {
			readonly type: 'select';
			readonly key: string;
			readonly label: string;
			readonly ariaLabel: string;
			readonly defaultValue: string;
			readonly options: readonly { readonly value: string; readonly label: string }[];
	  }
	| {
			readonly type: 'checkbox';
			readonly key: string;
			readonly label: string;
			readonly ariaLabel: string;
			readonly defaultChecked?: boolean;
	  };

interface TableFormDialogConfig<TPayload> {
	readonly label?: string;
	readonly icon?: string;
	readonly hostClass: string;
	readonly applyLabel: string;
	readonly buttonLabel?: string;
	readonly fields: readonly TableFormField[];
	readonly toPayload: (value: Record<string, string | boolean>) => TPayload;
	readonly applyChangedOnly?: boolean;
}

const TABLE_FORM_PANEL_DEFAULT_TOP = '2.2rem';
const TABLE_FORM_PANEL_TOOLBAR_GAP_PX = 4;
const TABLE_FORM_PANEL_VIEWPORT_GAP_PX = 8;
const TABLE_FORM_PANEL_OPEN_Z_INDEX = '80';
const TABLE_FORM_PANEL_CLOSED_Z_INDEX = '30';
let tableFormDialogIdCounter = 0;

function isTableLayoutValue(value: unknown): boolean {
	if (!value || typeof value !== 'object') return false;
	return (value as { layout?: unknown }).layout === 'layout';
}

class TableFormDialogView<TPayload> extends View {
	private readonly _id = `editor-table-form-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _error: HTMLElement | null = null;
	private readonly _controls = new Map<string, HTMLInputElement | HTMLSelectElement>();
	private readonly _initialControlValues = new Map<string, string | boolean>();
	private _viewportListenersAttached = false;
	private readonly _handleViewportChange = (): void => {
		if (this.isOpen()) this._positionPanelBelowToolbar();
	};

	constructor(
		locale: Locale | undefined,
		private readonly _config: TableFormDialogConfig<TPayload> & { readonly label: string; readonly icon: string },
	) {
		super();
		this.set({ locale, label: translate(locale, _config.label), isEnabled: false, value: null });
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:value', () => this._syncValue());
	}

	override focus(): void {
		this._button?.focus();
	}

	override destroy(): void {
		this._detachViewportListeners();
		super.destroy();
	}

	open(): void {
		if (!this.element) this.render();
		this._clearValidationMessage();
		this._syncValue();
		this._setPanelOpen(true);
		this._firstEditableControl()?.focus();
	}

	close(): void {
		this._clearValidationMessage();
		this._setPanelOpen(false);
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	protected override createElement(): HTMLElement {
		const panelId = `editor-table-form-dialog-${++tableFormDialogIdCounter}`;
		const dialogLabel = this._t(this._config.label);
		const host = document.createElement('span');
		host.className = `ck ${this._config.hostClass}`;
		host.setAttribute('aria-label', dialogLabel);
		applyUiLanguageAttributes(host, this);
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
		button.className = 'ck ck-button ck-table-button';
		const buttonLabel = this._t(this._config.buttonLabel ?? this._config.label);
		button.setAttribute('aria-label', buttonLabel);
		button.setAttribute('aria-haspopup', 'dialog');
		button.setAttribute('aria-expanded', 'false');
		button.setAttribute('aria-controls', panelId);
		button.innerHTML = `<span class="ck ck-button__icon">${this._config.icon}</span>${createVisuallyHiddenButtonLabel(
			buttonLabel,
		)}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.id = panelId;
		panel.className = `ck ${this._config.hostClass}__panel`;
		applyUiLanguageAttributes(panel, this);
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-label', dialogLabel);
		panel.setAttribute('aria-modal', 'false');
		panel.hidden = true;
		panel.addEventListener('mousedown', event => {
			if (shouldAllowNativePanelMouseFocus(event.target)) return;
			event.preventDefault();
		});
		Object.assign(panel.style, {
			position: 'absolute',
			top: TABLE_FORM_PANEL_DEFAULT_TOP,
			left: '0',
			zIndex: TABLE_FORM_PANEL_CLOSED_Z_INDEX,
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
			textAlign: 'start',
		});

		for (const field of this._config.fields) {
			const label = document.createElement('label');
			label.textContent = this._t(field.label);
			label.style.textAlign = 'start';
			const control = this._createControl(field);
			control.id = `${this._id}-${field.key}`;
			label.htmlFor = control.id;
			panel.append(label, control);
			this._controls.set(field.key, control);
		}

		const actions = document.createElement('span');
		actions.style.gridColumn = '1 / span 2';
		actions.style.display = 'inline-flex';
		actions.style.gap = '0.35rem';
		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = this._t('Apply');
		apply.style.textAlign = 'center';
		apply.setAttribute('aria-label', this._t(this._config.applyLabel));
		apply.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});
		apply.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			this._apply();
		});
		actions.append(apply);
		panel.append(actions);

		const error = document.createElement('div');
		error.hidden = true;
		error.setAttribute('role', 'alert');
		error.className = `ck ${this._config.hostClass}__validation`;
		error.style.gridColumn = '1 / span 2';
		error.style.color = '#b00020';
		error.style.lineHeight = '1.35';
		panel.append(error);

		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._error = error;
		this._syncEnabled();
		this._syncValue();
		return host;
	}

	private _createControl(field: TableFormField): HTMLInputElement | HTMLSelectElement {
		if (field.type === 'select') {
			const select = document.createElement('select');
			select.setAttribute('aria-label', this._t(field.ariaLabel));
			Object.assign(select.style, { width: '100%', height: '1.8rem', boxSizing: 'border-box' });
			for (const option of field.options) {
				const item = document.createElement('option');
				item.value = option.value;
				item.textContent = this._t(option.label);
				select.append(item);
			}
			select.addEventListener('keydown', event => this._handleKeydown(event));
			return select;
		}

		const input = document.createElement('input');
		input.type = field.type === 'checkbox' ? 'checkbox' : 'text';
		input.setAttribute('aria-label', this._t(field.ariaLabel));
		if (field.type === 'text') {
			input.placeholder = field.placeholder ? this._t(field.placeholder) : '';
			Object.assign(input.style, { width: '100%', height: '1.8rem', boxSizing: 'border-box' });
		}
		input.addEventListener('keydown', event => this._handleKeydown(event));
		return input;
	}

	private _handleKeydown(event: KeyboardEvent): void {
		if (selectAllTextControlOnShortcut(event)) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			this._apply();
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			this.close();
		}
	}

	private _apply(): void {
		const value: Record<string, string | boolean> = {};
		for (const field of this._config.fields) {
			const control = this._controls.get(field.key);
			if (!control) continue;
			const current =
				control instanceof HTMLInputElement && control.type === 'checkbox' ? control.checked : control.value;
			if (this._config.applyChangedOnly && Object.is(current, this._initialControlValues.get(field.key))) {
				continue;
			}
			value[field.key] = current;
		}
		for (const field of this._config.fields) {
			if (this._config.applyChangedOnly && !(field.key in value)) continue;
			if (field.type !== 'text' || !field.validate) continue;
			const raw = value[field.key];
			const text = typeof raw === 'string' ? raw : '';
			if (field.validate(text)) continue;
			this._showValidationMessage(this._t(field.validationMessage ?? 'The value is invalid.'));
			return;
		}
		this._clearValidationMessage();
		this.fire('execute', this._config.toPayload(value));
		this.close();
	}

	private _syncValue(): void {
		const raw = this.get('value');
		const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
		for (const field of this._config.fields) {
			const control = this._controls.get(field.key);
			if (!control) continue;
			const current = value[field.key];
			if (field.type === 'checkbox') {
				const checked = typeof current === 'boolean' ? current : Boolean(field.defaultChecked);
				(control as HTMLInputElement).checked = checked;
				this._initialControlValues.set(field.key, checked);
				continue;
			}
			if (field.type === 'select') {
				const next = typeof current === 'string' ? current : field.defaultValue;
				const value = field.options.some(option => option.value === next) ? next : field.defaultValue;
				control.value = value;
				this._initialControlValues.set(field.key, value);
				continue;
			}
			const text = typeof current === 'string' ? current : (field.defaultValue ?? '');
			control.value = text;
			this._initialControlValues.set(field.key, text);
		}
	}

	private _syncEnabled(): void {
		if (!this._button) return;
		const enabled = Boolean(this.get('isEnabled'));
		this._button.disabled = !enabled;
		this._button.style.opacity = enabled ? '1' : '0.55';
		this._button.style.cursor = enabled ? 'pointer' : 'default';
		if (enabled) this._button.removeAttribute('aria-disabled');
		else this._button.setAttribute('aria-disabled', 'true');
		if (!enabled && !this._panelHasFocus()) this.close();
	}

	private _panelHasFocus(): boolean {
		if (!this._panel || this._panel.hidden) return false;
		const active = typeof document !== 'undefined' ? document.activeElement : null;
		return !!active && this._panel.contains(active);
	}

	private _firstEditableControl(): HTMLInputElement | HTMLSelectElement | null {
		for (const control of this._controls.values()) {
			if (!control.disabled) return control;
		}
		return null;
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
		this._button?.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
		if (isOpen) {
			this._attachViewportListeners();
			this._positionPanelBelowToolbar();
			if (typeof requestAnimationFrame === 'function') {
				requestAnimationFrame(() => {
					if (this.isOpen()) this._positionPanelBelowToolbar();
				});
			}
		} else {
			this._detachViewportListeners();
			this._panel.style.position = 'absolute';
			this._panel.style.top = TABLE_FORM_PANEL_DEFAULT_TOP;
			this._panel.style.left = '0';
			this._panel.style.zIndex = TABLE_FORM_PANEL_CLOSED_Z_INDEX;
		}
	}

	private _attachViewportListeners(): void {
		if (this._viewportListenersAttached) return;
		const win = this.element?.ownerDocument?.defaultView ?? window;
		win.addEventListener('scroll', this._handleViewportChange, true);
		win.addEventListener('resize', this._handleViewportChange);
		this._viewportListenersAttached = true;
	}

	private _detachViewportListeners(): void {
		if (!this._viewportListenersAttached) return;
		const win = this.element?.ownerDocument?.defaultView ?? window;
		win.removeEventListener('scroll', this._handleViewportChange, true);
		win.removeEventListener('resize', this._handleViewportChange);
		this._viewportListenersAttached = false;
	}

	private _showValidationMessage(message: string): void {
		if (!this._error) return;
		this._error.textContent = message;
		this._error.hidden = false;
	}

	private _clearValidationMessage(): void {
		if (!this._error) return;
		this._error.textContent = '';
		this._error.hidden = true;
	}

	private _t(message: string): string {
		return translate(this, message);
	}

	private _positionPanelBelowToolbar(): void {
		const panel = this._panel;
		const host = this.element;
		const button = this._button;
		if (!panel || !host || !button) return;

		panel.style.position = 'fixed';
		panel.style.zIndex = TABLE_FORM_PANEL_OPEN_Z_INDEX;

		const toolbar = host.closest<HTMLElement>('.ck-toolbar');
		const triggerRect = button.getBoundingClientRect();
		const toolbarRect = toolbar?.getBoundingClientRect();
		const panelRect = panel.getBoundingClientRect();
		const viewportWidth = document.documentElement.clientWidth || window.innerWidth || 0;
		const viewportHeight = document.documentElement.clientHeight || window.innerHeight || 0;
		const anchorBottom = Math.max(triggerRect.bottom, toolbarRect?.bottom ?? triggerRect.bottom);
		const preferredTop = anchorBottom + TABLE_FORM_PANEL_TOOLBAR_GAP_PX;
		const visibleBottom = viewportHeight > 0 ? viewportHeight - TABLE_FORM_PANEL_VIEWPORT_GAP_PX : 0;
		const maxTop =
			viewportHeight > 0
				? Math.max(
						TABLE_FORM_PANEL_VIEWPORT_GAP_PX,
						visibleBottom - Math.max(0, panelRect.height),
					)
				: preferredTop;
		const top = viewportHeight > 0 ? Math.min(Math.max(TABLE_FORM_PANEL_VIEWPORT_GAP_PX, preferredTop), maxTop) : preferredTop;
		const maxLeft =
			viewportWidth > 0
				? Math.max(
						TABLE_FORM_PANEL_VIEWPORT_GAP_PX,
						viewportWidth - panelRect.width - TABLE_FORM_PANEL_VIEWPORT_GAP_PX,
					)
				: triggerRect.left;
		const left = Math.min(Math.max(TABLE_FORM_PANEL_VIEWPORT_GAP_PX, triggerRect.left), maxLeft);

		panel.style.top = `${Math.ceil(top)}px`;
		panel.style.left = `${Math.ceil(left)}px`;
		if (viewportHeight > 0 && panelRect.height > viewportHeight - TABLE_FORM_PANEL_VIEWPORT_GAP_PX * 2) {
			panel.style.maxHeight = `${Math.max(0, viewportHeight - TABLE_FORM_PANEL_VIEWPORT_GAP_PX * 2)}px`;
			panel.style.overflowY = 'auto';
		} else {
			panel.style.maxHeight = '';
			panel.style.overflowY = '';
		}
	}
}

const tablePropertiesDialogConfig: TableFormDialogConfig<TablePropertiesOptions> = {
	hostClass: 'ck-table-properties-dialog',
	applyLabel: 'Apply table properties',
	applyChangedOnly: true,
	fields: [
		{
			type: 'text',
			key: 'width',
			label: 'Width',
			ariaLabel: 'Table width',
			placeholder: '100%, 480px, blank clears',
			validate: isEmptyOrPositiveCssLength,
			validationMessage:
				'The value is invalid. Avoid whitespace. Use a value greater than zero, such as 10px, 2em, 50%, or 12rem.',
		},
		{
			type: 'text',
			key: 'border',
			label: 'Border',
			ariaLabel: 'Table border',
			placeholder: '1px solid #999, blank clears',
		},
		{
			type: 'select',
			key: 'alignment',
			label: 'Alignment',
			ariaLabel: 'Table alignment',
			defaultValue: 'default',
			options: [
				{ value: 'default', label: 'Default' },
				{ value: 'left', label: 'Left' },
				{ value: 'center', label: 'Center' },
				{ value: 'right', label: 'Right' },
			],
		},
		{
			type: 'select',
			key: 'captionSide',
			label: 'Caption',
			ariaLabel: 'Caption side',
			defaultValue: 'bottom',
			options: [
				{ value: 'top', label: 'Top' },
				{ value: 'bottom', label: 'Bottom' },
			],
		},
	],
	toPayload: value => {
		const payload: Record<string, unknown> = {};
		if ('width' in value) payload.width = emptyToNull(value.width);
		if ('border' in value) payload.border = emptyToNull(value.border);
		if ('captionSide' in value) payload.captionSide = value.captionSide === 'bottom' ? 'bottom' : 'top';
		if ('alignment' in value) {
			payload.alignment =
				value.alignment === 'left' || value.alignment === 'center' || value.alignment === 'right'
					? value.alignment
					: null;
		}
		return payload as TablePropertiesOptions;
	},
};

const cellPropertiesDialogConfig: TableFormDialogConfig<CellPropertiesOptions> = {
	hostClass: 'ck-cell-properties-dialog',
	applyLabel: 'Apply cell properties',
	applyChangedOnly: true,
	fields: [
		{
			type: 'text',
			key: 'width',
			label: 'Width',
			ariaLabel: 'Cell width',
			placeholder: '80px, 20%, blank clears',
			validate: isEmptyOrCssLength,
			validationMessage:
				'The value is invalid. Avoid whitespace. Use a number or a CSS length such as 10px, 2em, 50%, or 12rem.',
		},
		{
			type: 'text',
			key: 'background',
			label: 'Background',
			ariaLabel: 'Cell background',
			placeholder: '#ffeeaa, blank clears',
		},
		{
			type: 'text',
			key: 'border',
			label: 'Border',
			ariaLabel: 'Cell border',
			placeholder: '1px solid #999, blank clears',
		},
		{
			type: 'select',
			key: 'alignment',
			label: 'Text align',
			ariaLabel: 'Cell text alignment',
			defaultValue: 'default',
			options: [
				{ value: 'default', label: 'Default' },
				{ value: 'left', label: 'Left' },
				{ value: 'center', label: 'Center' },
				{ value: 'right', label: 'Right' },
				{ value: 'justify', label: 'Justify' },
			],
		},
		{ type: 'checkbox', key: 'header', label: 'Header cell', ariaLabel: 'Cell header' },
	],
	toPayload: value => {
		const payload: Record<string, unknown> = {};
		if ('width' in value) payload.width = emptyToNull(value.width);
		if ('background' in value) payload.background = emptyToNull(value.background);
		if ('border' in value) payload.border = emptyToNull(value.border);
		if ('alignment' in value) {
			payload.alignment =
				value.alignment === 'left' ||
				value.alignment === 'center' ||
				value.alignment === 'right' ||
				value.alignment === 'justify'
					? value.alignment
					: null;
		}
		if ('header' in value) payload.header = value.header === true;
		return payload as CellPropertiesOptions;
	},
};

const columnResizeDialogConfig: TableFormDialogConfig<ResizeColumnOptions> = {
	hostClass: 'ck-table-column-resize-dialog',
	applyLabel: 'Apply column resize',
	fields: [
		{
			type: 'text',
			key: 'width',
			label: 'Width',
			ariaLabel: 'Column width',
			placeholder: '120px, blank clears',
			defaultValue: '120px',
			validate: isEmptyOrCssLength,
			validationMessage:
				'The value is invalid. Avoid whitespace. Use a number or a CSS length such as 10px, 2em, 50%, or 12rem.',
		},
	],
	toPayload: value => ({ width: emptyToNull(value.width) }),
};

const tableCaptionDialogConfig: TableFormDialogConfig<ToggleCaptionOptions> = {
	hostClass: 'ck-table-caption-dialog',
	applyLabel: 'Apply table caption',
	fields: [
		{
			type: 'text',
			key: 'text',
			label: 'Caption',
			ariaLabel: 'Table caption text',
			placeholder: 'Caption text',
		},
	],
	toPayload: value => ({ text: typeof value.text === 'string' ? value.text : '', position: 'bottom' }),
};

function emptyToNull(value: string | boolean | undefined): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed ? trimmed : null;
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

function isEmptyOrCssLength(value: string): boolean {
	return value.trim() === '' || normalizeCssLength(value) !== null;
}

function isEmptyOrPositiveCssLength(value: string): boolean {
	return value.trim() === '' || normalizePositiveCssLength(value) !== null;
}

function isPositiveIntegerWithin(value: string, min: number, max: number): boolean {
	const trimmed = value.trim();
	if (!/^\d+$/.test(trimmed)) return false;
	const parsed = Number.parseInt(trimmed, 10);
	return parsed >= min && parsed <= max;
}

function parsePositiveIntegerWithin(
	value: string | boolean | undefined,
	fallback: number,
	min: number,
	max: number,
): number {
	if (typeof value !== 'string') return fallback;
	const trimmed = value.trim();
	if (!/^\d+$/.test(trimmed)) return fallback;
	const parsed = Number.parseInt(trimmed, 10);
	if (parsed < min || parsed > max) return fallback;
	return parsed;
}

function shouldAllowNativePanelMouseFocus(target: EventTarget | null): boolean {
	const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
	return !!element?.closest('input, select, textarea, button, label');
}
