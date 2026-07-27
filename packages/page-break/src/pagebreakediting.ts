// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import PageBreakCommand from './pagebreakcommand.js';
import {
	PAGE_BREAK_CLASS,
	PAGE_BREAK_COMMAND,
	PAGE_BREAK_MARKER,
	PAGE_BREAK_MODEL,
	PAGE_BREAK_VIEW,
} from './constants.js';
import { installPageBreakStyles } from './pagebreakstyles.js';

function isPageBreakElement(element: { getAttribute(name: string): string | undefined }): boolean {
	if (element.getAttribute(PAGE_BREAK_MARKER) === 'true') return true;
	const classes = (element.getAttribute('class') ?? '').split(/\s+/);
	if (classes.includes(PAGE_BREAK_CLASS)) return true;
	const style = element.getAttribute('style') ?? '';
	return /(?:^|;)\s*page-break-(?:before|after)\s*:\s*(?:always|left|right|recto|verso)\b/i.test(style);
}

/** Registers the pageBreak block object, conversion, styles, and command. */
export default class PageBreakEditing extends Plugin {
	static override readonly pluginName = 'PageBreakEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.config.define({ pageBreak: { showPreview: true } });
		installPageBreakStyles();
		editor.model.schema.register(PAGE_BREAK_MODEL, { inheritAllFrom: '$blockObject' });
		const showPreview = readShowPreviewConfig(editor.config.get('pageBreak'));

		editor.conversion.upcast.onElement(
			PAGE_BREAK_VIEW,
			({ element, consumable }) => {
				if (!isPageBreakElement(element)) return null;
				if (!consumable.consume(element, 'name')) return null;
				return { name: PAGE_BREAK_MODEL };
			},
			priorities.high,
		);

		editor.conversion.for('dataDowncast').elementToElement({
			model: PAGE_BREAK_MODEL,
			view: (_modelElement, { writer }) =>
				writer.createContainerElement(PAGE_BREAK_VIEW, {
					class: PAGE_BREAK_CLASS,
					[PAGE_BREAK_MARKER]: 'true',
				}),
		});

		editor.conversion.for('editingDowncast').elementToElement({
			model: PAGE_BREAK_MODEL,
			view: (_modelElement, { writer }) => {
				const div = writer.createContainerElement(PAGE_BREAK_VIEW, {
					class: `${PAGE_BREAK_CLASS} editor-page-break`,
					[PAGE_BREAK_MARKER]: 'true',
				});
				toWidget(writer, div, {
					label: editor.t('Page break'),
					...(showPreview ? { className: 'editor-page-break-widget' } : {}),
				});
				return div;
			},
		});

		editor.addCommand(PAGE_BREAK_COMMAND, new PageBreakCommand());
	}
}

function readShowPreviewConfig(value: unknown): boolean {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return true;
	return (value as { readonly showPreview?: unknown }).showPreview !== false;
}
