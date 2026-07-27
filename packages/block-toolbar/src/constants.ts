// SPDX-License-Identifier: MIT

export const BLOCK_TOOLBAR_PLUGIN = 'BlockToolbar';
export const BLOCK_TOOLBAR_EDITING_PLUGIN = 'BlockToolbarEditing';
export const BLOCK_TOOLBAR_UI_PLUGIN = 'BlockToolbarUI';

export const BLOCK_TOOLBAR_ATTRIBUTE = 'data-editor-clone-block-toolbar';
export const BLOCK_TOOLBAR_CLASS = 'ck-block-toolbar';
export const BLOCK_TOOLBAR_ACTION_ATTRIBUTE = 'data-editor-clone-block-toolbar-action';
export const BLOCK_TOOLBAR_BLOCK_NAME_ATTRIBUTE = 'data-editor-clone-block-toolbar-block-name';
export const BLOCK_TOOLBAR_BLOCK_INDEX_ATTRIBUTE = 'data-editor-clone-block-toolbar-block-index';
export const BLOCK_TOOLBAR_STYLE_ID = 'editor-clone-block-toolbar-styles';

export const BLOCK_LINK_ID_ATTRIBUTE = 'blockLinkId';
export const BLOCK_LINK_ID_VIEW_ATTRIBUTE = 'data-editor-clone-block-link-id';
export const BLOCK_LINK_ID_PREFIX = 'editor-block-';

export const BLOCK_TOOLBAR_DUPLICATE_COMMAND = 'blockToolbarDuplicate';
export const BLOCK_TOOLBAR_COPY_LINK_COMMAND = 'blockToolbarCopyLink';

export const FOCUS_BLOCK_TOOLBAR_KEYSTROKE = 'Alt+F9';

export const DEFAULT_BLOCK_TOOLBAR_TYPES = [
	{ model: 'paragraph', label: 'Paragraph' },
	{ model: 'heading2', label: 'Heading 2' },
	{ model: 'heading3', label: 'Heading 3' },
	{ model: 'heading4', label: 'Heading 4' },
] as const;
