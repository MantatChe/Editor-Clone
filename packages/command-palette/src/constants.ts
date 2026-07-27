// SPDX-License-Identifier: MIT

export const COMMAND_PALETTE_PLUGIN = 'CommandPalette';
export const COMMAND_PALETTE_REGISTRY_PLUGIN = 'CommandPaletteRegistry';
export const COMMAND_PALETTE_UI_PLUGIN = 'CommandPaletteUI';
export const COMMAND_PALETTE_ATTRIBUTE = 'data-editor-clone-command-palette';
export const COMMAND_PALETTE_ACTION_ATTRIBUTE = 'data-editor-clone-command-palette-action';
export const COMMAND_PALETTE_ACTIVE_ATTRIBUTE = 'data-editor-clone-command-palette-active';
export const COMMAND_PALETTE_CLASS = 'editor-clone-command-palette';
export const OPEN_COMMAND_PALETTE_KEYSTROKE = 'Ctrl+K';
export const DEFAULT_COMMAND_PALETTE_MAX_RESULTS = 12;

export const COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS = Object.freeze({
	formatting: true,
	blocks: true,
	insertions: true,
	navigation: true,
	history: true,
	tables: true,
	plugins: true,
});
