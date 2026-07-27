// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { LIST_ITEM_MODEL, LIST_MODEL } from '../constants.js';

/**
 * Registers the multi-block list item schema extension.
 *
 * List items keep their P3-S01 direct-text shape for simple items, but may also
 * host real block elements and nested list containers. Extending `$block` means
 * every block-like feature already registered before List (paragraph, headings,
 * codeBlock, etc.) becomes legal inside `listItem`; extending `$blockObject`
 * keeps object widgets such as block images inside the same list item instead
 * of forcing them out of the list and restarting ordered-list numbering.
 */
export function registerListMultiblockSchema(schema: model.Schema): void {
	schema.extend('$block', { allowIn: LIST_ITEM_MODEL });
	schema.extend('$blockObject', { allowIn: LIST_ITEM_MODEL });
	schema.extend(LIST_MODEL, { allowIn: LIST_ITEM_MODEL });
}
