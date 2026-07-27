// SPDX-License-Identifier: MIT

export { default as Widget } from './widgetplugin.js';
export { default as WidgetEditing } from './widgetediting.js';
export {
	default as WidgetTypeAround,
	INSERT_PARAGRAPH_AFTER_WIDGET_COMMAND,
	INSERT_PARAGRAPH_BEFORE_WIDGET_COMMAND,
} from './widgettypearound.js';
export { default as WidgetKeystrokes } from './widgetkeystrokes.js';
export { default as WidgetToolbarRepository } from './widgettoolbarrepository.js';
export type { WidgetToolbarDefinition, WidgetToolbarTarget } from './widgettoolbarrepository.js';
export { default as WidgetResize, beginWidgetResize, updateWidgetResize, applyWidgetResize } from './widgetresize.js';
export type { WidgetResizeResult, WidgetResizeSession } from './widgetresize.js';
export {
	EDITOR_WIDGET_ATTRIBUTE,
	EDITOR_WIDGET_CLASS,
	EDITOR_WIDGET_EDITABLE_ATTRIBUTE,
	EDITOR_WIDGET_EDITABLE_CLASS,
	EDITOR_WIDGET_FAKE_SELECTION_CLASS,
	EDITOR_WIDGET_HANDLE_CLASS,
	EDITOR_WIDGET_INLINE_CLASS,
	EDITOR_WIDGET_SELECTED_CLASS,
	EDITOR_WIDGET_TYPE_AROUND_CLASS,
	createWidgetSelectionHandle,
	createWidgetTypeAroundButton,
	isWidgetEditableViewElement,
	isWidgetViewElement,
	setWidgetFakeSelection,
	toInlineWidget,
	toWidget,
	toWidgetEditable,
	type WidgetEditableOptions,
	type WidgetOptions,
} from './widget.js';
export {
	findAdjacentWidget,
	getSelectedWidgetElement,
	insertParagraphAroundWidget,
	isWidgetModelElement,
	moveSelectionAcrossWidget,
	selectWidget,
} from './modelutils.js';
