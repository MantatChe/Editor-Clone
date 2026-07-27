// SPDX-License-Identifier: MIT

export { default as Emoji } from './emoji.js';
export { default as EmojiEditing } from './emojiediting.js';
export { default as EmojiUI } from './emojui.js';
export { default as EmojiCommand } from './emojicommand.js';
export { default as EmojiPickerView } from './emojipickerview.js';
export { default as EmojiDialogView } from './emojidialogview.js';
export {
	EMOJI_COMMAND,
	DEFAULT_EMOJI_RESULT_LIMIT,
	EMOJI_IMAGE_MODEL,
	EMOJI_IMAGE_ID,
	EMOJI_IMAGE_SRC,
	EMOJI_IMAGE_ALT,
	EMOJI_IMAGE_WIDTH,
	EMOJI_IMAGE_HEIGHT,
	EMOJI_IMAGE_CLASS,
	EMOJI_IMAGE_ATTRIBUTES,
} from './constants.js';
export {
	getEmojiCatalog,
	loadEmojiCatalog,
	configureEmojiCatalog,
	resolveEmojiDefinitionsUrl,
	isEmojiCharacter,
	normalizeEmojiEntry,
	normalizeEmojiImageUrl,
	searchEmojis,
	matchColonEmojiQuery,
} from './emojidata.js';
export type { EmojiEntry, EmojiCatalogConfig, ColonEmojiQueryMatch } from './emojidata.js';
export { readEmojiConfig, isEmojiEnabled, isColonTriggerEnabled } from './config.js';
export type { EmojiConfig } from './config.js';
export type { EmojiCommandExecuteOptions } from './emojicommand.js';
export { collectTextBeforePosition } from './textutils.js';
