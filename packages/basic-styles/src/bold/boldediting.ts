// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import BoldCommand from './boldcommand.js';
import { applyBoldToChildren, isBoldFontWeight, isNormalFontWeight } from './upcasthelpers.js';

/**
 * Downcast priority for the bold view AttributeElement wrapper.
 *
 * Lower numbers render closer to the outside of nested inline formatting
 * (W3C ascending priority). `5` places bold outside italic (future `20`)
 * so nesting becomes `<em><strong>…</strong></em>`.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-strong-element
 */
export const BOLD_ATTR_PRIORITY = 5;

const BOLD_PHRASING_TAGS = ['strong', 'b'] as const;

/**
 * Registers schema, converters, the `bold` command, and Ctrl/Cmd+B.
 *
 * Downcast always emits `<strong>`. Upcast accepts `<b>` per HTML LS; export
 * normalizes to `<strong>`.
 */
export default class BoldEditing extends Plugin {
	static override readonly pluginName = 'BoldEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'bold' });
		editor.model.schema.setAttributeProperties('bold', { isFormatting: true });

		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		const command = new BoldCommand();
		editor.addCommand('bold', command);
		editor.keystrokes.set('Ctrl+B', { commandName: 'bold' });
	}

	private _registerUpcast(): void {
		const upcast = this.editor.conversion.upcast;

		for (const tag of BOLD_PHRASING_TAGS) {
			upcast.onElement(
				tag,
				({ element, consumable, children }) => {
					if (!consumable.consume(element, 'name')) return null;
					return {
						name: 'paragraph',
						children: flattenInlineParagraphWrappers(applyBoldToChildren(children.slice())),
					};
				},
				priorities.high,
			);
		}

		upcast.onElement(
			'span',
			({ element, consumable, children }) => {
				const style = element.getAttribute('style') ?? '';
				if (isNormalFontWeight(style)) {
					if (!consumable.test(element, 'name') || !consumable.test(element, 'styles:font-weight')) return null;
					consumable.consume(element, 'name');
					consumable.consume(element, 'styles:font-weight');
					return {
						name: 'paragraph',
						children: children.map(child =>
							'type' in child && child.type === 'text'
								? { ...child, attributes: { ...(child.attributes ?? {}), bold: false } }
								: child,
						),
					};
				}
				if (!isBoldFontWeight(style)) return null;
				if (!consumable.test(element, 'name') || !consumable.test(element, 'styles:font-weight')) return null;
				consumable.consume(element, 'name');
				consumable.consume(element, 'styles:font-weight');
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(applyBoldToChildren(children.slice())),
				};
			},
			priorities.highest,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion.for(pipeline).attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', BOLD_ATTR_PRIORITY),
		});
	}
}
