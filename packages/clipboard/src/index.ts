// SPDX-License-Identifier: MIT

export { default as Clipboard } from './clipboard.js';
export {
	default as ClipboardAccess,
	PasteFromClipboardCommand,
	type ClipboardAccessFailureData,
	type ClipboardAccessFailureReason,
	type ClipboardAccessResult,
} from './clipboardaccess.js';
export { default as ClipboardAccessDialogView } from './clipboardaccessdialogview.js';
export { default as ClipboardUI } from './clipboardui.js';
export { default as ClipboardPipeline } from './clipboardpipeline.js';
export { applyClipboardCharacterFilter } from './clipboardpipeline.js';
export type {
	ClipboardCharacterFilterConfig,
	ClipboardCharacterFilterContext,
	ClipboardCharacterFilterOptions,
	ClipboardCodePointRange,
	ClipboardDataTransfer,
	ClipboardInputData,
	ClipboardUnicodeNormalization,
} from './clipboardpipeline.js';
export { default as DragDropPipeline } from './dragdrop/dragdroppipeline.js';
export * from './html/index.js';
export { allowDrop, firstDropImageFile, readDropHtml } from './dragdrop/dragdroputils.js';
export { default as PasteMarkdown } from './markdown/pastemarkdown.js';
export { default as PasteMarkdownEditing } from './markdown/pastemarkdownediting.js';
export { detectMarkdownPlainText } from './markdown/detectmarkdownplaintext.js';
export { parseMarkdownPaste } from './markdown/parsemarkdownpaste.js';
export { assertPasteMarkdownConfigCompatible, isPasteMarkdownEnabled } from './markdown/pastemarkdownediting.js';
