// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import SuperscriptCommand from './superscriptcommand.js';
import { applySuperscriptToChildren } from './upcasthelpers.js';

/** Downcast priority for the superscript view AttributeElement wrapper. */
export const SUPERSCRIPT_ATTR_PRIORITY = 20;

/**
 * Registers schema, converters, and the `superscript` command.
 *
 * Downcast always emits `<sup>`. Upcast accepts `<sup>`. Superscript is
 * mutually exclusive with `subscript` through the commands and upcast helpers.
 */
export default class SuperscriptEditing extends Plugin {
	static override readonly pluginName = 'SuperscriptEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'superscript' });
		editor.model.schema.setAttributeProperties('superscript', { isFormatting: true });

		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		editor.addCommand('superscript', new SuperscriptCommand());
	}

	private _registerUpcast(): void {
		this.editor.conversion.upcast.onElement(
			'sup',
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(applySuperscriptToChildren(children.slice())),
				};
			},
			priorities.high,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			'superscript',
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				if (!api.consumable.consume(text, 'attribute:superscript')) return;

				const viewText = api.mapper.toViewText(text);
				if (!viewText?.parent) return;

				const cleared =
					data.newValue === null ||
					data.newValue === undefined ||
					data.newValue === false ||
					data.newValue !== true;
				if (cleared) {
					this._unwrapSuperscriptAncestor(viewText, api.writer);
					return;
				}

				if (this._hasSuperscriptAncestor(viewText)) return;

				const target = findBaselineShiftTarget(viewText, 'sup', shouldKeepContinuousUnderlineOutside(text));
				const range = api.writer.createRange(
					api.writer.createPositionBefore(target),
					api.writer.createPositionAfter(target),
				);
				api.writer.wrap(range, api.writer.createAttributeElement('sup', SUPERSCRIPT_ATTR_PRIORITY));
			},
			priorities.normal,
		);
	}

	private _hasSuperscriptAncestor(node: view.ViewNode): boolean {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'sup') return true;
			parent = 'parent' in parent ? parent.parent : null;
		}
		return false;
	}

	private _unwrapSuperscriptAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'sup') {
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

function findBaselineShiftTarget(
	viewText: view.ViewText,
	scriptElementName: 'sup' | 'sub',
	keepContinuousUnderlineOutside: boolean,
): view.ViewNode {
	let target: view.ViewNode = viewText;
	let parent = viewText.parent;

	while (
		parent instanceof view.AttributeElement &&
		parent.parent &&
		(!keepContinuousUnderlineOutside || parent.name !== 'u') &&
		parent.name !== scriptElementName &&
		parent.name !== 'sup' &&
		parent.name !== 'sub'
	) {
		target = parent;
		parent = parent.parent;
	}

	return target;
}

function shouldKeepContinuousUnderlineOutside(text: model.Text): boolean {
	if (text.getAttribute('underline') !== true) return false;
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
