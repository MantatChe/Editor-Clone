// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import CodeCommand from './codecommand.js';
import { CODE_EXCLUSIVE_ATTRIBUTES } from './attributecompat.js';
import { applyCodeToChildren } from './upcasthelpers.js';

/**
 * Downcast priority for the inline code view AttributeElement wrapper.
 */
export const CODE_ATTR_PRIORITY = 1;

/**
 * Registers schema, converters, and the `code` command.
 *
 * Inline code has no default keystroke in this clean-room slice. It is
 * exclusive with visual inline styles: bold, italic, underline, and
 * strikethrough are stripped on upcast/apply and suppressed on downcast if a
 * malformed model state carries them alongside `code`.
 */
export default class CodeEditing extends Plugin {
	static override readonly pluginName = 'CodeEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'code' });
		editor.model.schema.setAttributeProperties('code', { isFormatting: true });

		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');
		this._registerStyleSuppression('dataDowncast');
		this._registerStyleSuppression('editingDowncast');

		editor.addCommand('code', new CodeCommand());
	}

	private _registerUpcast(): void {
		this.editor.conversion.upcast.onElement(
			'code',
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				const literalHtml = serializeCodeElementChildrenWithImages(element);
				if (literalHtml !== null) {
					return {
						name: 'paragraph',
						children: [{ type: 'text', data: literalHtml, attributes: { code: true } }],
					};
				}
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(applyCodeToChildren(children.slice())),
				};
			},
			priorities.high,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			'code',
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				if (!api.consumable.consume(text, 'attribute:code')) return;

				const viewText = api.mapper.toViewText(text);
				if (!viewText?.parent) return;

				const cleared =
					data.newValue === null ||
					data.newValue === undefined ||
					data.newValue === false ||
					data.newValue !== true;
				if (cleared) {
					this._unwrapCodeAncestor(viewText, api.writer);
					return;
				}

				if (this._hasCodeAncestor(viewText)) return;

				const immediate = viewText.parent;
				const target =
					immediate instanceof view.AttributeElement && immediate.name !== 'code' && immediate.parent
						? immediate
						: viewText;
				const range = api.writer.createRange(
					api.writer.createPositionBefore(target),
					api.writer.createPositionAfter(target),
				);
				api.writer.wrap(range, api.writer.createAttributeElement('code', CODE_ATTR_PRIORITY));
			},
			priorities.high,
		);
	}

	private _registerStyleSuppression(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		for (const key of CODE_EXCLUSIVE_ATTRIBUTES) {
			this.editor.conversion[pipeline].onAttribute(
				key,
				(_info, data, api) => {
					const text = data.item;
					if (!(text instanceof model.Text)) return;
					const cleared =
						data.newValue === null ||
						data.newValue === undefined ||
						data.newValue === false ||
						data.newValue !== true;
					if (cleared) return;
					if (text.getAttribute('code') !== true) return;
					api.consumable.consume(text, `attribute:${key}`);
				},
				priorities.highest,
			);
		}
	}

	private _hasCodeAncestor(node: view.ViewNode): boolean {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'code') return true;
			parent = 'parent' in parent ? parent.parent : null;
		}
		return false;
	}

	private _unwrapCodeAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 'code') {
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

function serializeCodeElementChildrenWithImages(element: view.ViewElement): string | null {
	if (!containsViewElement(element, 'img')) return null;
	return [...element.getChildren()].map(serializeCodeChild).join('');
}

function containsViewElement(element: view.ViewElement, name: string): boolean {
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name || containsViewElement(child, name)) return true;
	}
	return false;
}

function serializeCodeChild(child: view.ViewNode): string {
	if (child instanceof view.ViewText) return child.data;
	if (!(child instanceof view.ViewElement)) return '';
	const attributes = [...child.getAttributes()]
		.map(([name, value]) => `${name}="${escapeAttribute(String(value))}"`)
		.join(' ');
	const open = attributes ? `<${child.name} ${attributes}>` : `<${child.name}>`;
	if (isVoidHtmlElement(child.name)) return open;
	return `${open}${[...child.getChildren()].map(serializeCodeChild).join('')}</${child.name}>`;
}

function isVoidHtmlElement(name: string): boolean {
	return /^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i.test(name);
}

function escapeAttribute(value: string): string {
	return value.replace(/[&"<]/g, char => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[char]!);
}
