// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import { ParagraphEditing } from '@editor-clone/paragraph';
import BookmarkCommand from './bookmarkcommand.js';
import { BOOKMARK_CLASS, BOOKMARK_ID, BOOKMARK_MODEL } from './constants.js';
import { normalizeBookmarkId } from './bookmarkutils.js';

interface BookmarkDowncastData {
	readonly item: unknown;
	readonly key?: string;
	readonly newValue?: unknown;
}

interface BookmarkDowncastApi {
	readonly consumable: { consume(item: unknown, type: string): boolean };
	readonly writer: view.DowncastWriter;
	readonly mapper: {
		bindElements(modelElement: model.Element, viewElement: view.ViewElement): void;
		toViewElement(modelElement: model.Element): view.ViewElement | null | undefined;
	};
}

/** Registers inline bookmark schema and data/editing conversion. */
export default class BookmarkEditing extends Plugin {
	static override readonly pluginName = 'BookmarkEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register(BOOKMARK_MODEL, {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
			allowAttributes: BOOKMARK_ID,
		});
		editor.model.schema.extend('$block', { allowChildren: BOOKMARK_MODEL });

		editor.conversion.upcast.onElement(
			'a',
			({ element, consumable }) => {
				const className = element.getAttribute('class') ?? '';
				const rawId = element.getAttribute('id') ?? element.getAttribute('name');
				const isBookmarkClass = className.split(/\s+/).includes(BOOKMARK_CLASS);
				const isLegacyBookmarkAnchor = !isBookmarkClass && isEmptyLegacyBookmarkAnchor(element);
				if (!isBookmarkClass && !isLegacyBookmarkAnchor) return null;
				const id = normalizeBookmarkId(rawId);
				if (!id || !consumable.consume(element, 'name')) return null;
				return { name: BOOKMARK_MODEL, attributes: { [BOOKMARK_ID]: id } };
			},
			priorities.highest,
		);

		this._registerDowncast('dataDowncast', false);
		this._registerDowncast('editingDowncast', true);
		editor.addCommand('bookmark', new BookmarkCommand());
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast', editing: boolean): void {
		this.editor.conversion[pipeline].onInsert(
			BOOKMARK_MODEL,
			(_info, data, api) => this._insertBookmark(data, api, editing),
			priorities.high,
		);
		this.editor.conversion[pipeline].onAttribute(
			BOOKMARK_ID,
			(_info, data, api) => this._updateBookmarkId(data, api, editing),
			priorities.high,
		);
	}

	private _insertBookmark(data: BookmarkDowncastData, api: BookmarkDowncastApi, editing: boolean): void {
		const item = data.item;
		if (!(item instanceof model.Element) || item.name !== BOOKMARK_MODEL) return;
		if (!api.consumable.consume(item, 'name')) return;
		const id = normalizeBookmarkId(item.getAttribute(BOOKMARK_ID)) ?? 'bookmark';
		const viewEl = api.writer.createContainerElement(
			'a',
			editing
				? { id, class: BOOKMARK_CLASS, tabindex: '-1', 'aria-label': `Bookmark ${id}` }
				: { id, class: BOOKMARK_CLASS, tabindex: '-1' },
		);
		api.mapper.bindElements(item, viewEl);
	}

	private _updateBookmarkId(data: BookmarkDowncastData, api: BookmarkDowncastApi, editing: boolean): void {
		const item = data.item;
		if (!(item instanceof model.Element) || item.name !== BOOKMARK_MODEL) return;
		if (data.key && !api.consumable.consume(item, `attribute:${data.key}`)) return;
		const viewEl = api.mapper.toViewElement(item);
		if (!viewEl) return;
		const id = normalizeBookmarkId(data.newValue) ?? 'bookmark';
		api.writer.setAttribute(viewEl, 'id', id);
		api.writer.setAttribute(viewEl, 'class', BOOKMARK_CLASS);
		api.writer.setAttribute(viewEl, 'tabindex', '-1');
		if (editing) api.writer.setAttribute(viewEl, 'aria-label', `Bookmark ${id}`);
	}
}

function isEmptyLegacyBookmarkAnchor(element: view.ViewElement): boolean {
	if (element.hasAttribute('href')) return false;
	if (!element.hasAttribute('id') && !element.hasAttribute('name')) return false;
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewText && child.data.trim() === '') continue;
		return false;
	}
	return true;
}
