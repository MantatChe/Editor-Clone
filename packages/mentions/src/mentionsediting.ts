// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import type { EmitterEventInfo } from '@editor-clone/utils';
import { priorities } from '@editor-clone/utils';

import InsertMentionCommand, { MENTION_ATTRIBUTE } from './mentionscommand.js';

/** Priority for mention attribute element (lower than link). */
const MENTION_ATTR_PRIORITY = 10;

interface MentionDowncastData {
	readonly item: unknown;
	readonly key?: string;
	readonly newValue?: unknown;
}

interface MentionDowncastApi {
	readonly consumable: { consume(item: unknown, type: string): boolean };
	readonly writer: view.DowncastWriter;
	readonly mapper: { toViewText(text: model.Text): view.ViewText | null | undefined };
}

/**
 * Registers the `mention` model attribute on `$text`, upcast/downcast
 * converters, and the `insertMention` command.
 *
 * Upcast: `<span class="mention" data-mention="@name">` -> `mention` attribute.
 * Downcast: `mention` attribute -> `<span class="mention" data-mention="@name">@name</span>`.
 */
export default class MentionsEditing extends Plugin {
	static override readonly pluginName = 'MentionsEditing';

	override init(): void {
		const editor = this.editor;

		// Register the mention attribute on $text.
		editor.model.schema.extend('$text', { allowAttributes: MENTION_ATTRIBUTE });

		// Register converters.
		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		// Register the command.
		editor.addCommand('insertMention', new InsertMentionCommand());
	}

	/**
	 * Upcast: `<span class="mention" data-mention="@name">` -> text with
	 * `mention` attribute set to the `data-mention` value.
	 */
	private _registerUpcast(): void {
		this.editor.conversion.upcast.onElement(
			'span',
			({ element, consumable, children }) => {
				const dataMention = element.getAttribute('data-mention');
				if (typeof dataMention !== 'string' || !dataMention) return null;

				const cls = element.getAttribute('class') ?? '';
				if (!cls.split(/\s+/).includes('mention')) return null;

				if (!consumable.consume(element, 'name')) return null;

				// Apply mention attribute to all text children.
				const annotatedChildren = children.map(child => {
					if ('type' in child && child.type === 'text') {
						return {
							...child,
							attributes: {
								...(child.attributes as Record<string, unknown> ?? {}),
								[MENTION_ATTRIBUTE]: dataMention,
							},
						};
					}
					return child;
				});

				return {
					name: 'paragraph',
					children: annotatedChildren,
				};
			},
			priorities.high,
		);
	}

	/**
	 * Downcast: `mention` attribute on model text -> wrap in
	 * `<span class="mention" data-mention="value">`.
	 */
	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onAttribute(
			MENTION_ATTRIBUTE,
			(info: EmitterEventInfo, data: MentionDowncastData, api: MentionDowncastApi) =>
				this._downcastMention(info, data, api),
			priorities.high,
		);
	}

	private _downcastMention(
		_info: EmitterEventInfo,
		data: MentionDowncastData,
		api: MentionDowncastApi,
	): void {
		const text = data.item;
		if (!(text instanceof model.Text)) return;
		if (!api.consumable.consume(text, `attribute:${MENTION_ATTRIBUTE}`)) return;

		const viewText = api.mapper.toViewText(text);
		if (!viewText?.parent) return;

		const mentionValue = typeof data.newValue === 'string' ? data.newValue : null;

		if (!mentionValue) {
			// Attribute removed — unwrap.
			this._unwrapMentionAncestor(viewText, api.writer);
			return;
		}

		// Check if already wrapped.
		const existing = this._findMentionAncestor(viewText);
		if (existing) {
			api.writer.setAttribute(existing, 'data-mention', mentionValue);
			return;
		}

		// Wrap in <span class="mention" data-mention="@name">.
		const range = api.writer.createRange(
			api.writer.createPositionBefore(viewText),
			api.writer.createPositionAfter(viewText),
		);
		const mentionEl = api.writer.createAttributeElement(
			'span',
			MENTION_ATTR_PRIORITY,
			{
				'class': 'mention',
				'data-mention': mentionValue,
			},
		);
		api.writer.wrap(range, mentionEl);
	}

	private _findMentionAncestor(node: view.ViewNode): view.AttributeElement | null {
		let parent = node.parent;
		while (parent) {
			if (
				parent instanceof view.AttributeElement &&
				parent.name === 'span' &&
				parent.getAttribute('data-mention') !== undefined
			) {
				return parent;
			}
			parent = 'parent' in parent ? parent.parent : null;
		}
		return null;
	}

	private _unwrapMentionAncestor(node: view.ViewNode, writer: view.DowncastWriter): void {
		const mention = this._findMentionAncestor(node);
		if (!mention) return;
		const range = writer.createRange(
			writer.createPositionAt(mention, 0),
			writer.createPositionAt(mention, mention.maxOffset),
		);
		writer.unwrap(range, mention);
	}
}
