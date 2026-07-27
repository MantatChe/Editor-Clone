// SPDX-License-Identifier: MIT

export { default as PasteFromOffice } from './pastefromoffice.js';
export { default as PasteFromOfficeEditing } from './pastefromofficeediting.js';
export { detectOfficeHtml } from './detectofficehtml.js';
export { normalizeOfficeHtml } from './normalizeofficehtml.js';
export { stripConditionalComments } from './normalizers/stripconditionalcomments.js';
export { stripVmlBlocks } from './normalizers/stripvmlblocks.js';
export { preserveMsoSpaceruns } from './normalizers/preservemsospaceruns.js';
export { flattenMsoSpans } from './normalizers/flattenmsospans.js';
export { reconstructMsoLists } from './normalizers/reconstructmsolists.js';
export { stripMsoStyles } from './normalizers/stripmsostyles.js';
export { stripOfficeParagraphPlaceholders } from './normalizers/stripofficeparagraphplaceholders.js';
export { inlineStylesheets } from './normalizers/inlinestylesheets.js';
export { mergeListSoftBreakParagraphs } from './normalizers/mergelistsoftbreakparagraphs.js';
export { stripOrphanOfficeCssText } from './normalizers/striporphanofficecsstext.js';
export { ensureTableCellBorderStyles } from './normalizers/ensuretablecellborderstyles.js';
export { detectGoogleDocsHtml } from './google-docs/detectgoogledocshtml.js';
export { normalizeGoogleDocsHtml } from './google-docs/normalizegoogledocshtml.js';
export { stripFragmentComments } from './google-docs/normalizers/stripfragmentcomments.js';
export { stripDocsGuids } from './google-docs/normalizers/stripdocsguids.js';
export { unwrapDocsBoldWrappers } from './google-docs/normalizers/unwrapdocsboldwrappers.js';
export { flattenDocsSpans } from './google-docs/normalizers/flattendocsspans.js';
