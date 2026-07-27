// SPDX-License-Identifier: MIT

import type { PluginConstructor } from '@editor-clone/core';
import { Autoformat } from '@editor-clone/autoformat';
import { AutoTextTransform } from '@editor-clone/auto-text-transform';
import { Emoji } from '@editor-clone/emoji';
import { FindAndReplace } from '@editor-clone/find-and-replace';
import { Footnote } from '@editor-clone/footnote';
import { Pagination } from '@editor-clone/pagination';
import { ContentMinimap } from '@editor-clone/content-minimap';
import { DocumentOutline } from '@editor-clone/document-outline';
import { TableOfContents } from '@editor-clone/table-of-contents';
import { PageBreak } from '@editor-clone/page-break';
import { ShowBlocks } from '@editor-clone/show-blocks';
import { SpecialCharacters } from '@editor-clone/special-characters';
import { InsertDateTime } from '@editor-clone/insert-date-time';
import { CLASSIC_EDITOR_PLUGINS } from './plugins.js';

/** Playground / pointer-QA plugin set: classic defaults plus P9 productivity features. */
export const DEVELOPER_PLUGINS: ReadonlyArray<PluginConstructor> = [
	...CLASSIC_EDITOR_PLUGINS,
	FindAndReplace,
	SpecialCharacters,
	InsertDateTime,
	ShowBlocks,
	DocumentOutline,
	TableOfContents,
	PageBreak,
	Footnote,
	Pagination,
	ContentMinimap,
	Autoformat,
	AutoTextTransform,
	Emoji,
];
