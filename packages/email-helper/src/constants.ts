// SPDX-License-Identifier: MIT

export const EMAIL_HELPER_COMMAND = 'emailHelper';
export const EMAIL_HELPER_COMPONENT = EMAIL_HELPER_COMMAND;
export const EMAIL_HELPER_FORCE_DISABLE_ID = 'email-helper:unsupported-for-email';

export const EMAIL_UNSUPPORTED_COMMANDS = Object.freeze([
	'htmlEmbed',
	'insertMediaEmbed',
	'mediaEmbedStyle',
	'sourceEditing',
	'enhancedSourceEditing',
	'showBlocks',
	'documentOutline',
	'insertTableOfContents',
	'pagination',
	'contentMinimap',
	'insertFootnote',
	'pageBreak',
]);

export const EMAIL_UNSUPPORTED_TOOLBAR_ITEMS = Object.freeze([
	...EMAIL_UNSUPPORTED_COMMANDS,
	'htmlComment',
	'findAndReplace',
]);

export const EMAIL_BASELINE_TOOLBAR_ITEMS = Object.freeze([
	'undo',
	'redo',
	'|',
	'heading',
	'|',
	'bold',
	'italic',
	'underline',
	'|',
	'link',
	'|',
	'bulletedList',
	'numberedList',
	'|',
	'insertTable',
	'tableProperties',
	'cellProperties',
	'emailHelper',
]);
