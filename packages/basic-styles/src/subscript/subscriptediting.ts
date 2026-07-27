// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import SubscriptCommand from './subscriptcommand.js';
import { applySubscriptToChildren } from './upcasthelpers.js';

/** Downcast priority for the subscript view AttributeElement wrapper. */
export const SUBSCRIPT_ATTR_PRIORITY = 20;

/**
 * Registers schema, converters, and the `subscript` command.
 *
 * Downcast always emits `<sub>`. Upcast accepts `<sub>`. Subscript is mutually
 * exclusive with `superscript`; if a malformed model carries both,
 * superscript wins on export so data never nests `<sub><sup>…` for one run.
 */
export default class SubscriptEditing extends Plugin {
	static override readonly pluginName = 'SubscriptEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'subscript' });
		editor.model.schema.setAttributeProperties('subscript', { isFormatting: true });

		this._registerUpcast();
		this._registerSuperscriptSuppression('dataDowncast');
		this._registerSuperscriptSuppression('editingDowncast');
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		editor.addCommand('subscript', new SubscriptCommand());
	}

	private _registerUpcast(): void {
		this.editor.conversion.upcast.onElement(
			'sub',
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(applySubscriptToChildren(children.slice())),
				};
			},
			priorities.high,
		);
	}

	private _registerSuperscriptSuppression(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			'subscript',
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				const cleared =
					data.newValue === null ||
					data.newValue === undefined ||
					data.newValue === false ||
					data.newValue !== true;
				if (cleared) return;
				if (text.getAttribute('superscript') !== true) return;
				api.consumable.consume(text, 'attribute:subscript');
			},
			priorities.highest,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			'subscript',
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				if (!api.consumable.consume(text, 'attribute:subscript')) return;

				const viewText = api.mapper.toViewText(text);
				if (!viewText?.parent) return;

				const cleared =
					data.newValue === null ||
					data.newValue === undefined ||
					data.newValue === false ||
					data.newValue !== true;
				if (cleared) {
					this._unwrapSubscriptAncestor(viewText, api.writer);
					return;
				}

				if (this._hasSubscriptAncestor(viewText)) return;

				const target = findBaselineShiftTarget(viewText, 'sub', shouldKeepContinuousUnderlineOutside(text));
				const range = api.writer.createRange(
					api.writer.createPositionBefore(target),
					api.writer.createPositionAfter(target),
				);
				api.writer.wrap(range, api.writer.createAttributeElement('sub', SUBSCRIPT_ATTR_PRIORITY));
			},
			priorities.normal,
		);
	}

	private _hasSubscriptAncestor(node: view.ViewNode): boolean {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'sub') return true;
			parent = 'parent' in parent ? parent.parent : null;
		}
		return false;
	}

	private _unwrapSubscriptAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'sub') {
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
