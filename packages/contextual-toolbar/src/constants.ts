// SPDX-License-Identifier: MIT

import type { ContextualToolbarWidgetName } from './types.js';

export const CONTEXTUAL_TOOLBAR_PLUGIN = 'ContextualToolbar';
export const CONTEXTUAL_TOOLBAR_UI_PLUGIN = 'ContextualToolbarUI';
export const CONTEXTUAL_TOOLBAR_ATTRIBUTE = 'data-editor-clone-contextual-toolbar';
export const CONTEXTUAL_TOOLBAR_TARGET_ATTRIBUTE = 'data-editor-clone-contextual-toolbar-target';
export const CONTEXTUAL_TOOLBAR_CLASS = 'ck-contextual-toolbar';
export const FOCUS_CONTEXTUAL_TOOLBAR_KEYSTROKE = 'Alt+F8';

export const CONTEXTUAL_WIDGET_MODEL_NAMES: Record<ContextualToolbarWidgetName, readonly string[]> = {
	table: ['table'],
	image: ['image', 'imageInline', 'imageCaption'],
	mediaEmbed: ['mediaEmbed'],
	details: ['details', 'detailsSummary', 'detailsContent'],
	math: ['mathBlock', 'mathInline'],
};

export const DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS: Record<ContextualToolbarWidgetName, readonly string[]> = {
	table: [
		'insertTableRowBelow',
		'insertTableColumnRight',
		'deleteTableRow',
		'deleteTableColumn',
		'mergeTableCells',
		'splitTableCell',
		'tableProperties',
		'cellProperties',
		'toggleTableCaption',
	],
	image: ['toggleImageCaption', 'imageAltText', 'imageStyle', 'linkImage', 'imageOptimizer'],
	mediaEmbed: ['insertMediaEmbed', 'mediaEmbedStyle'],
	details: ['toggleDetailsCollapse'],
	math: ['math'],
};
