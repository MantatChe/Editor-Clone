// SPDX-License-Identifier: MIT

import type { PluginConstructor } from '@editor-clone/core';
import { DEVELOPER_PLUGINS } from '@editor-clone/classic-editor/developerplugins';
import { GeneralHtmlSupport } from '@editor-clone/general-html-support';
import { HtmlComment } from '@editor-clone/html-comment';
import { HtmlEmbed } from '@editor-clone/html-embed';
import { MediaEmbed } from '@editor-clone/media-embed';
import { MediaEmbedResize } from '@editor-clone/media-embed-resize';
import SourceEditing from '@editor-clone/source-editing/sourceediting';
import { TextPartLanguage } from '@editor-clone/text-part-language';
import { WordCount } from '@editor-clone/word-count';
import { DocumentTitle } from '@editor-clone/document-title';
import { EmailHelper } from '@editor-clone/email-helper';
import { FullPageHtml } from '@editor-clone/full-page-html';

/** Playground / pointer-QA plugin set: developer defaults plus P8/P11/P12/P14-P17 opt-in features. */
export async function loadPlaygroundPlugins(
	params = new URLSearchParams(globalThis.location?.search ?? ''),
): Promise<ReadonlyArray<PluginConstructor>> {
	const plugins: PluginConstructor[] = [
		...DEVELOPER_PLUGINS,
		FullPageHtml,
		GeneralHtmlSupport,
		HtmlComment,
		HtmlEmbed,
		MediaEmbed,
		MediaEmbedResize,
		SourceEditing,
		TextPartLanguage,
		WordCount,
		DocumentTitle,
		EmailHelper,
	];

	if (shouldLoadPhase14Plugins(params)) {
		const [{ Comments }, { TrackChanges }, { RevisionHistory }, { Mention, MentionCollaboration }] =
			await Promise.all([
				import('@editor-clone/comments'),
				import('@editor-clone/track-changes'),
				import('@editor-clone/revision-history'),
				import('@editor-clone/mention'),
			]);
		plugins.push(Comments, TrackChanges, RevisionHistory, Mention, MentionCollaboration);
	}

	if (shouldLoadPhase15Plugins(params)) {
		const [{ Base64UploadAdapter }, { SimpleUploadAdapter }, { UploadcareLikeAdapter }, { AssetManager }] =
			await Promise.all([
				import('@editor-clone/upload-adapter-base64'),
				import('@editor-clone/upload-adapter-simple'),
				import('@editor-clone/upload-adapter-uploadcare-like'),
				import('@editor-clone/asset-manager'),
			]);
		plugins.push(Base64UploadAdapter, SimpleUploadAdapter, UploadcareLikeAdapter, AssetManager);
	}

	if (shouldLoadPhase16Plugins(params)) {
		const [{ ExportWord }, { ExportPdf }, { ImportWord }] = await Promise.all([
			import('@editor-clone/export-word'),
			import('@editor-clone/export-pdf'),
			import('@editor-clone/import-word'),
		]);
		plugins.push(ExportWord, ExportPdf, ImportWord);
	}

	if (shouldLoadPhase17Plugins(params)) {
		const [{ AiQuickActions }, { AiChat }, { AiReview }, { AiTranslate }] = await Promise.all([
			import('@editor-clone/ai-quick-actions'),
			import('@editor-clone/ai-chat'),
			import('@editor-clone/ai-review'),
			import('@editor-clone/ai-translate'),
		]);
		plugins.push(AiQuickActions, AiChat, AiReview, AiTranslate);
	}

	return plugins;
}

function shouldLoadPhase14Plugins(params: URLSearchParams): boolean {
	return (
		params.has('probes') ||
		params.has('phase14') ||
		params.has('p14Panels') ||
		params.has('p15Panels') ||
		params.has('p17Panels')
	);
}

function shouldLoadPhase15Plugins(params: URLSearchParams): boolean {
	return (
		params.has('probes') ||
		params.has('phase15') ||
		params.has('p15Base64Upload') ||
		params.has('p15SimpleUpload') ||
		params.has('p15Uploadcare') ||
		params.has('p15Panels')
	);
}

function shouldLoadPhase16Plugins(params: URLSearchParams): boolean {
	return params.has('probes') || params.has('phase16') || params.has('p16');
}

function shouldLoadPhase17Plugins(params: URLSearchParams): boolean {
	return params.has('probes') || params.has('phase17') || params.has('p17Panels');
}
