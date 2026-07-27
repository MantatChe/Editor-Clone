// SPDX-License-Identifier: MIT

import { stripConditionalComments } from './normalizers/stripconditionalcomments.js';
import { flattenMsoSpans } from './normalizers/flattenmsospans.js';
import { convertMsoHeadings } from './normalizers/convertmsoheadings.js';
import { preserveMsoSpaceruns } from './normalizers/preservemsospaceruns.js';
import { reconstructMsoLists } from './normalizers/reconstructmsolists.js';
import { stripHtmlComments } from './normalizers/striphtmlcomments.js';
import { stripMsoStyles } from './normalizers/stripmsostyles.js';
import { stripOrphanOfficeCssText } from './normalizers/striporphanofficecsstext.js';
import { normalizeLegacyInlineHtml } from './normalizers/normalizelegacyinlinehtml.js';
import { stripOfficeParagraphPlaceholders } from './normalizers/stripofficeparagraphplaceholders.js';
import { stripStylesheetElements } from './normalizers/stripstylesheetelements.js';
import { stripVmlBlocks } from './normalizers/stripvmlblocks.js';
import { replaceUnavailableLocalFileImages } from './normalizers/replaceunavailablelocalfileimages.js';
import { normalizeWordInternalLinks } from './normalizers/normalizewordinternallinks.js';
import { inlineStylesheets } from './normalizers/inlinestylesheets.js';
import { mergeListSoftBreakParagraphs } from './normalizers/mergelistsoftbreakparagraphs.js';
import { ensureTableCellBorderStyles } from './normalizers/ensuretablecellborderstyles.js';
import { promoteMsoHighlight } from './normalizers/promotemsohighlight.js';

/** Runs the Office HTML normalizer chain on P7-S01 sanitized markup. */
export function normalizeOfficeHtml(html: string): string {
	let result = html;
	result = stripConditionalComments(result);
	result = stripHtmlComments(result);
	result = stripOrphanOfficeCssText(result);
	result = inlineStylesheets(result);
	result = stripStylesheetElements(result);
	result = stripOfficeParagraphPlaceholders(result);
	result = stripVmlBlocks(result);
	result = replaceUnavailableLocalFileImages(result);
	result = normalizeWordInternalLinks(result);
	result = preserveMsoSpaceruns(result);
	result = convertMsoHeadings(result);
	result = flattenMsoSpans(result);
	result = reconstructMsoLists(result);
	result = mergeListSoftBreakParagraphs(result);
	result = promoteMsoHighlight(result);
	result = stripMsoStyles(result);
	result = ensureTableCellBorderStyles(result);
	result = normalizeLegacyInlineHtml(result);
	return result;
}
