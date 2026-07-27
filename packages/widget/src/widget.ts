// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';

export const EDITOR_WIDGET_CLASS = 'editor-widget';
export const EDITOR_WIDGET_HANDLE_CLASS = 'editor-widget__selection-handle';
export const EDITOR_WIDGET_EDITABLE_CLASS = 'editor-widget__editable';
export const EDITOR_WIDGET_SELECTED_CLASS = 'editor-widget_selected';
export const EDITOR_WIDGET_ATTRIBUTE = 'data-editor-clone-widget';
export const EDITOR_WIDGET_EDITABLE_ATTRIBUTE = 'data-editor-clone-widget-editable';
const DEFAULT_WIDGET_TOOLBAR_SHORTCUT = 'Alt+F10';
const DEFAULT_WIDGET_TOOLBAR_DESCRIPTION = 'Press Alt+F10 to focus the selected widget toolbar.';

export interface WidgetOptions {
	readonly label?: string;
	readonly className?: string;
	readonly inline?: boolean;
}

/**
 * Marks an editing-view element as a single, non-editable widget.
 *
 * The helper intentionally only mutates the editing view. Data downcast must use
 * clean semantic elements and must not copy widget-only attributes.
 */
export function toWidget<T extends view.ViewElement>(
	writer: view.DowncastWriter,
	element: T,
	options: WidgetOptions = {},
): T {
	const classes = new Set(classList(element.getAttribute('class')));
	classes.add(EDITOR_WIDGET_CLASS);
	if (options.className) {
		for (const value of classList(options.className)) classes.add(value);
	}
	writer.setAttribute(element, 'class', [...classes].join(' '));
	writer.setAttribute(element, EDITOR_WIDGET_ATTRIBUTE, 'true');
	writer.setAttribute(element, 'contenteditable', 'false');
	writer.setAttribute(element, 'role', options.inline ? 'img' : 'group');
	if (options.inline) {
		writer.setAttribute(
			element,
			'style',
			mergeStyle(element.getAttribute('style'), {
				display: 'inline-block',
				'vertical-align': 'middle',
				'line-height': '0',
			}),
		);
	}
	writer.setAttribute(element, 'aria-keyshortcuts', DEFAULT_WIDGET_TOOLBAR_SHORTCUT);
	writer.setAttribute(element, 'aria-description', DEFAULT_WIDGET_TOOLBAR_DESCRIPTION);
	if (options.label) writer.setAttribute(element, 'aria-label', options.label);
	return element;
}

export interface WidgetEditableOptions {
	readonly label?: string;
	readonly className?: string;
	readonly multiline?: boolean;
}

/**
 * Marks a nested editing-view element as the editable region inside a widget.
 *
 * Parent widgets are intentionally non-editable. This helper restores the
 * browser editing contract for child caption/body regions without copying any
 * widget-only markers to the data pipeline.
 */
export function toWidgetEditable<T extends view.ViewElement>(
	writer: view.DowncastWriter,
	element: T,
	options: WidgetEditableOptions = {},
): T {
	const classes = new Set(classList(element.getAttribute('class')));
	classes.add(EDITOR_WIDGET_EDITABLE_CLASS);
	if (options.className) {
		for (const value of classList(options.className)) classes.add(value);
	}
	writer.setAttribute(element, 'class', [...classes].join(' '));
	writer.setAttribute(element, EDITOR_WIDGET_EDITABLE_ATTRIBUTE, 'true');
	writer.setAttribute(element, 'contenteditable', 'true');
	writer.setAttribute(element, 'role', 'textbox');
	writer.setAttribute(element, 'aria-multiline', options.multiline === false ? 'false' : 'true');
	if (options.label) writer.setAttribute(element, 'aria-label', options.label);
	return element;
}

/** Creates a small editing-only grab handle for object widgets. */
export function createWidgetSelectionHandle(writer: view.DowncastWriter, label = 'Select widget'): view.UIElement {
	const handle = writer.createUIElement('span');
	writer.setAttribute(handle, 'class', EDITOR_WIDGET_HANDLE_CLASS);
	writer.setAttribute(handle, 'aria-hidden', 'true');
	writer.setAttribute(handle, 'title', label);
	writer.setAttribute(
		handle,
		'style',
		[
			'position:absolute',
			'top:-6px',
			'left:-6px',
			'width:10px',
			'height:10px',
			'border:1px solid #1e88e5',
			'border-radius:50%',
			'background:#fff',
			'box-shadow:0 0 0 2px rgba(30,136,229,.16)',
			'box-sizing:border-box',
			'pointer-events:none',
		].join(';'),
	);
	return handle;
}

export function isWidgetViewElement(element: view.ViewElement): boolean {
	return (
		element.getAttribute(EDITOR_WIDGET_ATTRIBUTE) === 'true' ||
		classList(element.getAttribute('class')).includes(EDITOR_WIDGET_CLASS)
	);
}

export function isWidgetEditableViewElement(element: view.ViewElement): boolean {
	return (
		element.getAttribute(EDITOR_WIDGET_EDITABLE_ATTRIBUTE) === 'true' ||
		classList(element.getAttribute('class')).includes(EDITOR_WIDGET_EDITABLE_CLASS)
	);
}

function classList(value: string | undefined): string[] {
	return (value ?? '')
		.split(/\s+/)
		.map(part => part.trim())
		.filter(Boolean);
}

function mergeStyle(style: string | undefined, updates: Record<string, string>): string {
	const declarations = new Map<string, string>();
	for (const declaration of (style ?? '').split(';')) {
		const separator = declaration.indexOf(':');
		if (separator <= 0) continue;
		const name = declaration.slice(0, separator).trim().toLowerCase();
		const value = declaration.slice(separator + 1).trim();
		if (name && value) declarations.set(name, value);
	}
	for (const [name, value] of Object.entries(updates)) declarations.set(name, value);
	return [...declarations.entries()].map(([name, value]) => `${name}:${value}`).join(';');
}

export const EDITOR_WIDGET_FAKE_SELECTION_CLASS = 'editor-widget_fake-selection';
export const EDITOR_WIDGET_INLINE_CLASS = 'editor-widget_inline';
export const EDITOR_WIDGET_TYPE_AROUND_CLASS = 'editor-widget__type-around';

export function setWidgetFakeSelection(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	selected: boolean,
	label?: string,
): void {
	setClassToken(writer, element, EDITOR_WIDGET_SELECTED_CLASS, selected);
	setClassToken(writer, element, EDITOR_WIDGET_FAKE_SELECTION_CLASS, selected);
	if (selected && label) writer.setAttribute(element, 'aria-label', label);
}

export function toInlineWidget<T extends view.ViewElement>(
	writer: view.DowncastWriter,
	element: T,
	options: Omit<WidgetOptions, 'inline'> = {},
): T {
	return toWidget(writer, element, {
		...options,
		inline: true,
		className: [options.className, EDITOR_WIDGET_INLINE_CLASS].filter(Boolean).join(' '),
	});
}

export function createWidgetTypeAroundButton(
	writer: view.DowncastWriter,
	position: 'before' | 'after',
	label = position === 'before' ? 'Insert paragraph before widget' : 'Insert paragraph after widget',
): view.UIElement {
	const button = writer.createUIElement('span');
	writer.setAttribute(button, 'class', `${EDITOR_WIDGET_TYPE_AROUND_CLASS} ${EDITOR_WIDGET_TYPE_AROUND_CLASS}_${position}`);
	writer.setAttribute(button, 'role', 'button');
	writer.setAttribute(button, 'aria-label', label);
	writer.setAttribute(button, 'data-editor-clone-widget-type-around', position);
	writer.setAttribute(
		button,
		'style',
		[
			'position:absolute',
			'left:50%',
			position === 'before' ? 'top:-0.75rem' : 'bottom:-0.75rem',
			'transform:translateX(-50%)',
			'width:1rem',
			'height:1rem',
			'border:1px solid #1e88e5',
			'border-radius:999px',
			'background:#fff',
			'box-shadow:0 1px 4px rgba(0,0,0,.16)',
			'box-sizing:border-box',
			'pointer-events:auto',
		].join(';'),
	);
	return button;
}

function setClassToken(writer: view.DowncastWriter, element: view.ViewElement, token: string, enabled: boolean): void {
	const classes = new Set(classList(element.getAttribute('class')));
	if (enabled) classes.add(token);
	else classes.delete(token);
	const next = [...classes].join(' ');
	if (next) writer.setAttribute(element, 'class', next);
	else writer.removeAttribute(element, 'class');
}
