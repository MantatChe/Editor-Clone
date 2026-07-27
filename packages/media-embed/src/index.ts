// SPDX-License-Identifier: MIT

export { default as MediaEmbed } from './mediaembed.js';
export { default as MediaEmbedEditing } from './mediaembedediting.js';
export { default as MediaEmbedUI } from './mediaembedui.js';
export { default as InsertMediaEmbedCommand } from './insertmediaembedcommand.js';
export * from './audio/index.js';
export { installMediaEmbedStyles, mediaEmbedClassSelector } from './mediaembedstyles.js';
export {
	MediaEmbedStyle,
	MediaEmbedStyleEditing,
	MediaEmbedStyleUI,
	MediaEmbedStyleCommand,
	MediaEmbedStyleDropdownView,
	DEFAULT_MEDIA_EMBED_STYLE_VALUE,
	DEFAULT_MEDIA_EMBED_STYLE_DEFINITIONS,
	MEDIA_EMBED_STYLE,
	MEDIA_EMBED_STYLE_COMMAND,
	getManagedMediaEmbedStyleClassNames,
	getMediaEmbedStyleDefinitionByName,
	normalizeMediaEmbedStyleDefinitions,
	normalizeMediaEmbedStyleValue,
	readMediaEmbedStyleAttributeFromClass,
	readMediaEmbedStyleDefinitions,
	readMediaEmbedStyleNameFromClass,
	registerMediaEmbedStyleDowncast,
	type MediaEmbedStyleCommandExecuteOptions,
	type MediaEmbedStyleDefinition,
	type RawMediaEmbedStyleDefinition,
} from './style/index.js';
export {
	MEDIA_EMBED_MODEL,
	MEDIA_URL_ATTRIBUTE,
	MEDIA_PROVIDER_ATTRIBUTE,
	MEDIA_HTML_ATTRIBUTES,
	MEDIA_EMBED_COMMAND,
	MEDIA_EMBED_CLASS,
	MEDIA_EMBED_MARKER,
	MEDIA_EMBED_STYLE_ID,
} from './constants.js';
export {
	DEFAULT_MEDIA_EMBED_PROVIDERS,
	normalizeMediaUrl,
	readMediaEmbedProviders,
	resolveAutoMediaEmbedForEditor,
	resolveMediaEmbed,
	type MediaEmbedConfig,
	type MediaEmbedProviderDefinition,
	type MediaEmbedResolution,
} from './mediaproviders.js';
export {
	DEFAULT_MEDIA_EMBED_SANDBOX_EXCLUSIONS,
	isMediaEmbedViewElement,
	readMediaEmbedFromModel,
	readUrlFromViewElement,
	shouldSandboxMediaEmbed,
} from './embedutils.js';
