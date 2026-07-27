// SPDX-License-Identifier: MIT

export const TABLE = 'table';
export const TABLE_ROW = 'tableRow';
export const TABLE_CELL = 'tableCell';
export const TABLE_CAPTION = 'tableCaption';
export const TABLE_SECTION = 'tableSection';

export const TABLE_WIDTH = 'tableWidth';
export const TABLE_HEIGHT = 'tableHeight';
export const TABLE_ALIGNMENT = 'tableAlignment';
export const TABLE_LAYOUT = 'tableLayout';
export const TABLE_PLAIN_OUTPUT = 'tablePlainOutput';
export const TABLE_BORDER = 'tableBorder';
export const TABLE_BACKGROUND = 'tableBackground';
export const TABLE_TEXT_ALIGN = 'tableTextAlign';
export const TABLE_COLUMN_WIDTHS = 'tableColumnWidths';
export const TABLE_COLGROUP_ATTRIBUTES = 'tableColgroupAttributes';
export const TABLE_COLUMN_ATTRIBUTES = 'tableColumnAttributes';
export const TABLE_CAPTION_SIDE = 'tableCaptionSide';
export const TABLE_ATTRIBUTES_ATTRIBUTE = 'tableAttributes';
export const TABLE_CAPTION_ATTRIBUTES = 'tableCaptionAttributes';
export const TABLE_ROW_ATTRIBUTES = 'tableRowAttributes';
export const TABLE_ROW_TEMPLATE_BEFORE = 'tableRowTemplateBefore';
export const TABLE_ROW_TEMPLATE_AFTER = 'tableRowTemplateAfter';
export const TABLE_ROW_TEMPLATE_WRAPPER = 'tableRowTemplateWrapper';
export const TABLE_SECTION_NAME = 'tableSectionName';
export const TABLE_SECTION_ATTRIBUTES = 'tableSectionAttributes';
export const TABLE_EMPTY_SECTIONS = 'tableEmptySections';

export const TABLE_CELL_COLSPAN = 'tableCellColspan';
export const TABLE_CELL_ROWSPAN = 'tableCellRowspan';
export const TABLE_CELL_WIDTH = 'tableCellWidth';
export const TABLE_CELL_BACKGROUND = 'tableCellBackground';
export const TABLE_CELL_BORDER = 'tableCellBorder';
export const TABLE_CELL_ALIGNMENT = 'tableCellAlignment';
export const TABLE_CELL_VERTICAL_ALIGNMENT = 'tableCellVerticalAlignment';
export const TABLE_CELL_ATTRIBUTES_ATTRIBUTE = 'tableCellAttributes';
export const TABLE_CELL_HEADER = 'tableCellHeader';
export const TABLE_CELL_SELECTED = 'tableCellSelected';
export const TABLE_CELL_MERGE_HISTORY = 'tableCellMergeHistory';

export const TABLE_CAPTION_ATTRIBUTE_KEYS = [TABLE_CAPTION_ATTRIBUTES] as const;
export const TABLE_ROW_ATTRIBUTE_KEYS = [
	TABLE_ROW_ATTRIBUTES,
	TABLE_ROW_TEMPLATE_BEFORE,
	TABLE_ROW_TEMPLATE_AFTER,
	TABLE_ROW_TEMPLATE_WRAPPER,
] as const;
export const TABLE_CELL_CUSTOM_ATTRIBUTE_KEYS = [TABLE_CELL_ATTRIBUTES_ATTRIBUTE] as const;

export const TABLE_ATTRIBUTES = [
	TABLE_WIDTH,
	TABLE_HEIGHT,
	TABLE_ALIGNMENT,
	TABLE_LAYOUT,
	TABLE_PLAIN_OUTPUT,
	TABLE_BORDER,
	TABLE_BACKGROUND,
	TABLE_TEXT_ALIGN,
	TABLE_COLUMN_WIDTHS,
	TABLE_COLGROUP_ATTRIBUTES,
	TABLE_COLUMN_ATTRIBUTES,
	TABLE_CAPTION_SIDE,
	TABLE_ATTRIBUTES_ATTRIBUTE,
	TABLE_SECTION_NAME,
	TABLE_SECTION_ATTRIBUTES,
	TABLE_EMPTY_SECTIONS,
] as const;
export const TABLE_CELL_ATTRIBUTES = [
	TABLE_CELL_COLSPAN,
	TABLE_CELL_ROWSPAN,
	TABLE_CELL_WIDTH,
	TABLE_CELL_BACKGROUND,
	TABLE_CELL_BORDER,
	TABLE_CELL_ALIGNMENT,
	TABLE_CELL_VERTICAL_ALIGNMENT,
	TABLE_CELL_HEADER,
	TABLE_CELL_SELECTED,
	TABLE_CELL_MERGE_HISTORY,
] as const;

export type TableAlignment = 'left' | 'center' | 'right';
export type TableCellAlignment = 'left' | 'center' | 'right' | 'justify';
export type TableCellVerticalAlignment = 'top' | 'middle' | 'bottom';
export type TableLayout = 'content' | 'layout';
export type TableCaptionSide = 'top' | 'bottom';
