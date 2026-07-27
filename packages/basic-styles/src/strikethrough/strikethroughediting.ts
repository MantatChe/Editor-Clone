// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers, ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import StrikethroughCommand from './strikethroughcommand.js';
import { applyStrikethroughToChildren, isLineThroughTextDecoration } from './upcasthelpers.js';

/**
 * Downcast priority for the strikethrough view AttributeElement wrapper.
 *
 * Lower numbers render closer to the outside of nested inline formatting.
 */
export const STRIKETHROUGH_ATTR_PRIORITY = 40;

const STRIKETHROUGH_PHRASING_TAGS = ['s', 'strike', 'del'] as const;

/**
 * Registers schema, converters, the `strikethrough` command, and Ctrl/Cmd+Shift+X.
 *
 * Downcast always emits `<s>`. Upcast accepts `<s>`, legacy `<strike>`,
 * `<del>`, and simple `text-decoration: line-through` spans; export normalizes
 * to `<s>`.
 */
export default class StrikethroughEditing extends Plugin {
	static override readonly pluginName = 'StrikethroughEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'strikethrough' });
		editor.model.schema.setAttributeProperties('strikethrough', { isFormatting: true });

		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		const command = new StrikethroughCommand();
		editor.addCommand('strikethrough', command);
		editor.keystrokes.set('Ctrl+Shift+X', { commandName: 'strikethrough' });
	}

	private _registerUpcast(): void {
		const upcast = this.editor.conversion.upcast;

		for (const tag of STRIKETHROUGH_PHRASING_TAGS) {
			upcast.onElement(
				tag,
				({ element, consumable, children }) => {
					if (!consumable.consume(element, 'name')) return null;
					return {
						name: 'paragraph',
						children: flattenInlineParagraphWrappers(applyStrikethroughToChildren(children.slice())),
					};
				},
				priorities.high,
			);
		}

		upcast.onElement(
			'span',
			({ element, consumable, children }) => {
				const style = element.getAttribute('style') ?? '';
				if (!isLineThroughTextDecoration(style)) return null;
				if (!consumable.consume(element, 'styles:text-decoration:line-through')) return null;
				consumable.consume(element, 'styles:text-decoration');
				consumable.consume(element, 'styles:text-decoration-line');
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(applyStrikethroughToChildren(children.slice())),
				};
			},
			priorities.normal,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			'strikethrough',
			(_info, data, api) => {
				const text = data.item;
				if (!(text instanceof model.Text)) return;
				if (!api.consumable.consume(text, 'attribute:strikethrough')) return;

				const viewText = api.mapper.toViewText(text);
				if (!viewText?.parent) return;

				const cleared =
					data.newValue === null ||
					data.newValue === undefined ||
					data.newValue === false ||
					data.newValue !== true;
				if (cleared) {
					this._unwrapStrikethroughAncestor(viewText, api.writer);
					return;
				}

				if (this._hasStrikethroughAncestor(viewText)) return;

				const immediate = viewText.parent;
				const target =
					immediate instanceof view.AttributeElement &&
					immediate.name !== 's' &&
					immediate.parent &&
					!isBaselineShiftContainer(immediate) &&
					!isVisualStyleContainer(immediate)
						? immediate
						: viewText;
				const range = api.writer.createRange(
					api.writer.createPositionBefore(target),
					api.writer.createPositionAfter(target),
				);
				api.writer.wrap(range, api.writer.createAttributeElement('s', STRIKETHROUGH_ATTR_PRIORITY));
			},
			priorities.normal,
		);
	}

	private _hasStrikethroughAncestor(node: view.ViewNode): boolean {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 's') return true;
			parent = 'parent' in parent ? parent.parent : null;
		}
		return false;
	}

	private _unwrapStrikethroughAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		let parent = node.parent;
		while (parent) {
			if (parent instanceof view.AttributeElement && parent.name === 's') {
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
