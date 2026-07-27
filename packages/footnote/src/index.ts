// SPDX-License-Identifier: MIT

export { default as Footnote } from './footnote.js';
export { default as FootnoteEditing } from './footnoteediting.js';
export { default as FootnoteUI } from './footnoteui.js';
export { default as InsertFootnoteCommand } from './footnotecommand.js';
export {
	collectFootnoteReferenceOrder,
	createFootnoteId,
	ensureFootnoteSection,
	readFootnoteId,
	resolveFootnoteNumber,
} from './footnoteutils.js';
export { footnotePostFixer } from './footnotepostfixer.js';
export { refreshFootnoteReferenceLabels } from './footnoteconversion.js';
export {
	FOOTNOTE_REFERENCE_MODEL,
	FOOTNOTE_SECTION_MODEL,
	FOOTNOTE_ITEM_MODEL,
	FOOTNOTE_ID_ATTRIBUTE,
	INSERT_FOOTNOTE_COMMAND,
	FOOTNOTE_REF_CLASS,
	FOOTNOTE_SECTION_CLASS,
} from './constants.js';
