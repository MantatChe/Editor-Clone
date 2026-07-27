// SPDX-License-Identifier: MIT

import type { CommandPaletteActionDefinition } from './types.js';

export const BUILTIN_COMMAND_PALETTE_ACTIONS: readonly CommandPaletteActionDefinition[] = Object.freeze([
	commandAction('bold', 'Bold', 'Formatting', ['strong', 'weight'], 'formatting', 100),
	commandAction('italic', 'Italic', 'Formatting', ['emphasis', 'slant'], 'formatting', 100),
	commandAction('underline', 'Underline', 'Formatting', ['u'], 'formatting', 96),
	commandAction('strikethrough', 'Strikethrough', 'Formatting', ['strike', 'delete'], 'formatting', 94),
	commandAction('code', 'Inline code', 'Formatting', ['monospace'], 'formatting', 92),
	commandAction('subscript', 'Subscript', 'Formatting', ['sub'], 'formatting', 88),
	commandAction('superscript', 'Superscript', 'Formatting', ['sup'], 'formatting', 88),
	commandAction('removeFormat', 'Remove formatting', 'Formatting', ['clear formatting'], 'formatting', 86),
	commandAction('unlink', 'Unlink', 'Formatting', ['remove link'], 'formatting', 72),

	headingAction('paragraph', 'Paragraph', 98),
	headingAction('heading2', 'Heading 2', 96),
	headingAction('heading3', 'Heading 3', 94),
	headingAction('heading4', 'Heading 4', 92),
	commandAction('blockQuote', 'Block quote', 'Block conversion', ['quote'], 'blocks', 88),
	commandAction('bulletedList', 'Bulleted list', 'Block conversion', ['unordered list'], 'blocks', 84),
	commandAction('numberedList', 'Numbered list', 'Block conversion', ['ordered list'], 'blocks', 82),
	commandAction('legalList', 'Legal list', 'Block conversion', ['multi level list'], 'blocks', 78),
	commandAction('codeBlock', 'Code block', 'Block conversion', ['preformatted'], 'blocks', 76),

	commandAction('horizontalLine', 'Insert horizontal line', 'Insertion', ['separator', 'hr'], 'insertions', 90),
	commandAction('insertTable', 'Insert 2×2 table', 'Insertion', ['table', 'grid', '2x2', '2×2'], 'insertions', 88, [
		{ rows: 2, columns: 2 },
	]),
	commandAction('insertTableRowBelow', 'Insert table row below', 'Table', ['table row'], 'tables', 74),
	commandAction('insertTableColumnRight', 'Insert table column right', 'Table', ['table column'], 'tables', 72),
	commandAction('deleteTableRow', 'Delete table row', 'Table', ['remove table row'], 'tables', 58),
	commandAction('deleteTableColumn', 'Delete table column', 'Table', ['remove table column'], 'tables', 56),

	commandAction('selectAll', 'Select all content', 'Navigation', ['selection'], 'navigation', 70),
	commandAction('undo', 'Undo', 'History', ['history', 'revert'], 'history', 68),
	commandAction('redo', 'Redo', 'History', ['history', 'repeat'], 'history', 66),
]);

function commandAction(
	commandName: string,
	label: string,
	group: string,
	keywords: readonly string[],
	feature: string,
	priority: number,
	commandArgs: readonly unknown[] = [],
): CommandPaletteActionDefinition {
	return {
		id: `command:${commandName}`,
		label,
		group,
		keywords: [commandName, ...keywords],
		feature,
		priority,
		commandName,
		commandArgs,
	};
}

function headingAction(modelName: string, label: string, priority: number): CommandPaletteActionDefinition {
	return {
		id: `heading:${modelName}`,
		label,
		group: 'Block conversion',
		keywords: [modelName, 'heading', 'block type'],
		feature: 'blocks',
		priority,
		commandName: 'heading',
		commandArgs: [{ value: modelName }],
	};
}
