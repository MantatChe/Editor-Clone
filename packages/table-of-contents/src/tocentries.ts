// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { collectOutlineEntries, type OutlineEntry } from '@editor-clone/document-outline';
import { DEFAULT_MAX_HEADING_LEVEL, MAX_HEADING_LEVEL_ATTRIBUTE } from './constants.js';

type CollectOutlineEntriesWithOptions = (
	root: model.Element | model.DocumentFragment,
	options?: { readonly includeEmptyHeadings?: boolean },
) => OutlineEntry[];

export function readMaxHeadingLevel(element: model.Element): number {
	const raw = element.getAttribute(MAX_HEADING_LEVEL_ATTRIBUTE);
	const level = typeof raw === 'number' ? raw : Number(raw);
	if (!Number.isFinite(level)) return DEFAULT_MAX_HEADING_LEVEL;
	return Math.min(6, Math.max(1, Math.trunc(level)));
}

export function collectTocEntries(editor: Editor, tocElement: model.Element): OutlineEntry[] {
	const root = editor.model.getRoot('main');
	if (!root) return [];
	const maxLevel = readMaxHeadingLevel(tocElement);
	const includeEmptyHeadings = editor.config.get('tableOfContents.showEmptyHeadings') === true;
	const collectEntries = collectOutlineEntries as CollectOutlineEntriesWithOptions;
	return collectEntries(root, { includeEmptyHeadings }).filter(entry => {
		if (entry.element === tocElement) return false;
		if (!entry.text && !includeEmptyHeadings) return false;
		return entry.level <= maxLevel;
	});
}

export { scrollModelElementIntoView as scrollToHeading } from '@editor-clone/document-outline';
