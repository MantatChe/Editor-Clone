// SPDX-License-Identifier: MIT

import { flattenDocsSpans } from './normalizers/flattendocsspans.js';
import { stripDocsGuids } from './normalizers/stripdocsguids.js';
import { stripFragmentComments } from './normalizers/stripfragmentcomments.js';
import { unwrapDocsBoldWrappers } from './normalizers/unwrapdocsboldwrappers.js';
import { unwrapDocsListItemParagraphs } from './normalizers/unwrapdocslistitemparagraphs.js';
import { mergeListSoftBreakParagraphs } from '../normalizers/mergelistsoftbreakparagraphs.js';

/** Runs the Google Docs HTML normalizer chain on P7-S01 sanitized markup. */
export function normalizeGoogleDocsHtml(html: string): string {
	let result = html;
	result = result.replace(/>\s+</g, '><');
	result = stripFragmentComments(result);
	result = stripDocsGuids(result);
	result = unwrapDocsBoldWrappers(result);
	result = flattenDocsSpans(result);
	result = unwrapDocsListItemParagraphs(result);
	result = mergeListSoftBreakParagraphs(result);
	return result;
}
