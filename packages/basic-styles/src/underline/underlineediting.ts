// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import UnderlineCommand from './underlinecommand.js';
import { applyUnderlineToChildren, isUnderlineTextDecoration } from './upcasthelpers.js';

/**
 * Downcast priority for the underline view AttributeElement wrapper.
 *
 * Lower numbers render closer to the outside of nested inline formatting
 * (W3C ascending priority).
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-u-element
 */
export const UNDERLINE_ATTR_PRIORITY = 30;

const UNDERLINE_PHRASING_TAGS = ['u'] as const;

/**
 * Registers schema, converters, the `underline` command, and Ctrl/Cmd+U.
 *
 * Downcast always emits `<u>`. Upcast accepts `<u>` and simple
 * `text-decoration: underline` spans; export normalizes to `<u>`.
 */
export default class UnderlineEditing extends Plugin {
	static override readonly pluginName = 'UnderlineEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'underline' });
		editor.model.schema.setAttributeProperties('underline', { isFormatting: true });

		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		const command = new UnderlineCommand();
		editor.addCommand('underline', command);
		editor.keystrokes.set('Ctrl+U', { commandName: 'underline' });
	}

	private _registerUpcast(): void {
		const upcast = this.editor.conversion.upcast;

		for (const tag of UNDERLINE_PHRASING_TAGS) {
			upcast.onElement(
				tag,
				({ element, consumable, children }) => {
					if (!consumable.consume(element, 'name')) return null;
					return {
						name: 'paragraph',
						children: flattenInlineParagraphWrappers(applyUnderlineToChildren(children.slice())),
					};
				},
				priorities.high,
			);
		}

		upcast.onElement(
			'span',
			({ element, consumable, children }) => {
				const style = element.getAttribute('style') ?? '';
				if (!isUnderlineTextDecoration(style)) return null;
				if (!consumable.consume(element, 'styles:text-decoration:underline')) return null;
				consumable.consume(element, 'styles:text-decoration');
				consumable.consume(element, 'styles:text-decoration-line');
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(applyUnderlineToChildren(children.slice())),
				};
			},
			priorities.normal,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			'underline',
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				if (!api.consumable.consume(text, 'attribute:underline')) return;

				const viewText = api.mapper.toViewText(text);
				if (!viewText?.parent) return;

				const cleared =
					data.newValue === null ||
					data.newValue === undefined ||
					data.newValue === false ||
					data.newValue !== true;
				if (cleared) {
					this._unwrapUnderlineAncestor(viewText, api.writer);
					return;
				}

				if (this._hasUnderlineAncestor(viewText)) return;

				const immediate = viewText.parent;
				const wrapBaselineShift =
					immediate instanceof view.AttributeElement &&
					isBaselineShiftContainer(immediate) &&
					hasAdjacentPlainUnderlineText(text);
				const target =
					immediate instanceof view.AttributeElement &&
					immediate.name !== 'u' &&
					immediate.parent &&
					(!isBaselineShiftContainer(immediate) || wrapBaselineShift) &&
					!isVisualStyleContainer(immediate)
						? immediate
						: viewText;
				const range = api.writer.createRange(
					api.writer.createPositionBefore(target),
					api.writer.createPositionAfter(target),
				);
				api.writer.wrap(range, api.writer.createAttributeElement('u', UNDERLINE_ATTR_PRIORITY));
			},
			priorities.normal,
		);
	}

	private _hasUnderlineAncestor(node: view.ViewNode): boolean {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'u') return true;
			parent = 'parent' in parent ? parent.parent : null;
		}
		return false;
	}

	private _unwrapUnderlineAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'u') {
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

function isBaselineShiftContainer(element: view.AttributeElement): boolean {
	return element.name === 'sup' || element.name === 'sub';
}

function hasAdjacentPlainUnderlineText(text: model.Text): boolean {
	const parent = text.parent;
	const index = text.index;
	if (!(parent instanceof model.Element) || index === null) return false;
	return isPlainUnderlineText(parent.getChild(index - 1)) || isPlainUnderlineText(parent.getChild(index + 1));
}

function isPlainUnderlineText(node: model.Node | null | undefined): boolean {
	return (
		node instanceof model.Text &&
		node.getAttribute('underline') === true &&
		node.getAttribute('superscript') !== true &&
		node.getAttribute('subscript') !== true
	);
}

function isVisualStyleContainer(element: view.AttributeElement): boolean {
	if (element.name === 'mark') return true;
	if (element.name !== 'span') return false;
	const style = element.getAttribute('style') ?? '';
	const className = element.getAttribute('class') ?? '';
	return (
		/(?:^|;)\s*(?:color|background(?:-color)?|font-[a-z-]+)\s*:/i.test(style) ||
		/(?:^|\s)ck-highlight[-_a-z0-9]*(?:\s|$)/i.test(className)
	);
}
