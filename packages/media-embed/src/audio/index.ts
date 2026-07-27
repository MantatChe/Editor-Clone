// SPDX-License-Identifier: MIT

export { default as AudioEmbed } from './audioembed.js';
export { default as AudioEmbedEditing } from './audioembedediting.js';
export { default as AudioEmbedUI } from './audioembedui.js';
export { default as AudioEmbedDialogView, type AudioEmbedDialogExecuteValue } from './audioembeddialogview.js';
export {
	default as InsertAudioEmbedCommand,
	findSelectedAudioEmbed,
	AUDIO_EMBED_COMMAND,
} from './insertaudioembedcommand.js';
export {
	registerAudioEmbedDataDowncast,
	registerAudioEmbedEditingDowncast,
	registerAudioEmbedUpcast,
} from './audioembedconversion.js';
export {
	AUDIO_ASSET_ID_ATTRIBUTE,
	AUDIO_ASSET_ID_DATA_ATTRIBUTE,
	AUDIO_EMBED_CLASS,
	AUDIO_EMBED_MARKER,
	AUDIO_EMBED_MODEL,
	AUDIO_EMBED_VIEW,
	AUDIO_MIME_TYPE_ATTRIBUTE,
	AUDIO_MIME_TYPE_DATA_ATTRIBUTE,
	AUDIO_PROVIDER_ID,
	AUDIO_PROVIDER_VIEW,
	AUDIO_SOURCE_ATTRIBUTE,
	AUDIO_SOURCE_DATA_ATTRIBUTE,
	AUDIO_TITLE_ATTRIBUTE,
} from './constants.js';
export {
	audioControlAttributes,
	audioDataAttributes,
	audioModelAttributes,
	compactAttributes,
	normalizeAudioAssetId,
	normalizeAudioDataOutputMode,
	normalizeAudioEmbedAttributes,
	normalizeAudioMimeType,
	normalizeAudioSource,
	normalizeAudioTitle,
	readAudioDataOutputMode,
	readAudioEmbedConfig,
	readAudioEmbedFromModel,
	readAudioPreload,
	readAudioAttributesFromViewElement,
	readViewAudioMimeType,
	readViewAudioSource,
	resolveAudioAssetUrl,
	writeModelAudioEmbedAttributes,
	type AudioAssetUrlResolver,
	type AudioEmbedAttributes,
	type AudioEmbedConfig,
	type AudioEmbedDataOutputMode,
	type AudioEmbedSnapshot,
} from './audioembedutils.js';
export type { InsertAudioEmbedCommandValue, InsertAudioEmbedOptions } from './insertaudioembedcommand.js';
