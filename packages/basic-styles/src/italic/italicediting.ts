// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import ItalicCommand from './italiccommand.js';
import { applyItalicToChildren, isItalicFontStyle } from './upcasthelpers.js';

/**
 * Downcast priority for the italic view AttributeElement wrapper.
 *
 * Lower numbers render closer to the outside of nested inline formatting
 * (W3C ascending priority). Italic must be outside bold for the canonical
 * combined output `<em><strong>…</strong></em>`.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-em-element
 */
export const ITALIC_ATTR_PRIORITY = 4;

const ITALIC_PHRASING_TAGS = ['em', 'i'] as const;

/**
 * Registers schema, converters, the `italic` command, and Ctrl/Cmd+I.
 *
 * Downcast always emits `<em>`. Upcast accepts `<i>` per HTML LS; export
 * normalizes to `<em>`.
 */
export default class ItalicEditing extends Plugin {
	static override readonly pluginName = 'ItalicEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'italic' });
		editor.model.schema.setAttributeProperties('italic', { isFormatting: true });

		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		const command = new ItalicCommand();
		editor.addCommand('italic', command);
		editor.keystrokes.set('Ctrl+I', { commandName: 'italic' });
	}

	private _registerUpcast(): void {
		const upcast = this.editor.conversion.upcast;

		for (const tag of ITALIC_PHRASING_TAGS) {
			upcast.onElement(
				tag,
				({ element, consumable, children }) => {
					if (!consumable.consume(element, 'name')) return null;
					return {
						name: 'paragraph',
						children: flattenInlineParagraphWrappers(applyItalicToChildren(children.slice())),
					};
				},
				priorities.high,
			);
		}

		upcast.onElement(
			'span',
			({ element, consumable, children }) => {
				const style = element.getAttribute('style') ?? '';
				if (!isItalicFontStyle(style)) return null;
				if (!consumable.consume(element, 'styles:font-style')) return null;
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(applyItalicToChildren(children.slice())),
				};
			},
			priorities.normal,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			'italic',
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				if (!api.consumable.consume(text, 'attribute:italic')) return;

				const viewText = api.mapper.toViewText(text);
				if (!viewText?.parent) return;

				const cleared =
					data.newValue === null ||
					data.newValue === undefined ||
					data.newValue === false ||
					data.newValue !== true;
				if (cleared) {
					this._unwrapItalicAncestor(viewText, api.writer);
					return;
				}

				if (this._hasItalicAncestor(viewText)) return;

				// If bold is already materialized as the immediate wrapper, wrap the
				// whole `<strong>` in `<em>` so mixed formatting has canonical nesting:
				// `<em><strong>x</strong></em>`, never `<strong><em>x</em></strong>`.
				const immediate = viewText.parent;
				const target =
					immediate instanceof view.AttributeElement && immediate.name === 'strong' && immediate.parent
						? immediate
						: viewText;
				const range = api.writer.createRange(
					api.writer.createPositionBefore(target),
					api.writer.createPositionAfter(target),
				);
				api.writer.wrap(range, api.writer.createAttributeElement('em', ITALIC_ATTR_PRIORITY));
			},
			priorities.normal,
		);
	}

	private _hasItalicAncestor(node: view.ViewNode): boolean {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'em') return true;
			parent = 'parent' in parent ? parent.parent : null;
		}
		return false;
	}

	private _unwrapItalicAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'em') {
				const range = writer.createRange(
					writer.createPositionAt(parent, 0),
					writer.createPositionAt(parent, parent.maxOffset),
				);
				writer.unwrap(range, parent);
				return;
			}
			parent = 'parent' in parent ? parent.parent : null;
		}
	}
}
