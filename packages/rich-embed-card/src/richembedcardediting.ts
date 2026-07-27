// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	RICH_EMBED_CARD_COMMAND,
	RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE,
	RICH_EMBED_CARD_IMAGE_ATTRIBUTE,
	RICH_EMBED_CARD_MODEL,
	RICH_EMBED_CARD_PROVIDER_ATTRIBUTE,
	RICH_EMBED_CARD_TITLE_ATTRIBUTE,
	RICH_EMBED_CARD_URL_ATTRIBUTE,
} from './constants.js';
import InsertRichEmbedCardCommand, { insertRichCardFallbackLink } from './insertrichembedcardcommand.js';
import {
	normalizePastedRichCardUrl,
	normalizeRichCardDescription,
	normalizeRichCardImage,
	normalizeRichCardProvider,
	normalizeRichCardTitle,
	readRichCardMetadataResolver,
	shouldConvertPastedUrls,
	type RichEmbedCardConfig,
	type RichEmbedCardMetadata,
} from './richcardutils.js';
import {
	registerRichEmbedCardDataDowncast,
	registerRichEmbedCardEditingDowncast,
	registerRichEmbedCardUpcast,
} from './richembedcardconversion.js';
import { installRichEmbedCardStyles } from './richcardstyles.js';

interface SelectionSnapshot {
	readonly ranges: readonly model.Range[];
	readonly backward: boolean;
	readonly attributes: readonly [string, unknown][];
}

/** Registers rich embed card schema, conversion, command, and URL paste handling. */
export default class RichEmbedCardEditing extends Plugin {
	static override readonly pluginName = 'RichEmbedCardEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		installRichEmbedCardStyles();
		editor.config.define({
			richEmbedCard: {
				metadataResolver: null,
				convertPastedUrls: true,
			} satisfies RichEmbedCardConfig,
		});

		editor.model.schema.register(RICH_EMBED_CARD_MODEL, {
			inheritAllFrom: '$blockObject',
			allowAttributes: [
				RICH_EMBED_CARD_URL_ATTRIBUTE,
				RICH_EMBED_CARD_TITLE_ATTRIBUTE,
				RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE,
				RICH_EMBED_CARD_IMAGE_ATTRIBUTE,
				RICH_EMBED_CARD_PROVIDER_ATTRIBUTE,
			],
		});

		registerRichEmbedCardUpcast(editor);
		registerRichEmbedCardDataDowncast(editor.conversion.dataDowncast);
		registerRichEmbedCardEditingDowncast(editor.conversion.editingDowncast);
		editor.addCommand(RICH_EMBED_CARD_COMMAND, new InsertRichEmbedCardCommand());
		this._registerUrlPasteHandler();
	}

	private _registerUrlPasteHandler(): void {
		const editor = this.editor;
		this.listenTo(
			editor.editing.view,
			'paste',
			(evt, ...args) => {
				if (!shouldConvertPastedUrls(editor)) return;
				const event = args[0] as ClipboardEvent;
				if (event.clipboardData?.getData('text/html')?.trim()) return;
				const url = normalizePastedRichCardUrl(event.clipboardData?.getData('text/plain'));
				if (!url) return;
				if (!editor.model.selection.isCollapsed) return;

				event.preventDefault();
				evt.stop();
				const snapshot = captureSelectionSnapshot(editor);
				void this._insertResolvedPaste(url, snapshot);
			},
			{ priority: priorities.highest },
		);
	}

	private async _insertResolvedPaste(url: string, snapshot: SelectionSnapshot | null): Promise<void> {
		const editor = this.editor;
		const metadata = await resolvePasteMetadata(editor, url);
		restoreSelectionSnapshot(editor, snapshot);
		if (!metadata) {
			insertRichCardFallbackLink(editor, url);
			return;
		}
		await editor.execute(RICH_EMBED_CARD_COMMAND, { url, ...metadata, forceCard: true });
	}
}

async function resolvePasteMetadata(editor: Editor, url: string): Promise<RichEmbedCardMetadata | null> {
	const resolver = readRichCardMetadataResolver(editor);
	if (!resolver) return null;
	try {
		const raw = await resolver({ url });
		if (!raw) return null;
		const metadata = {
			title: normalizeRichCardTitle(raw.title),
			description: normalizeRichCardDescription(raw.description),
			image: normalizeRichCardImage(raw.image),
			provider: normalizeRichCardProvider(raw.provider),
		};
		return metadata.title || metadata.description || metadata.image || metadata.provider ? metadata : null;
	} catch {
		return null;
	}
}

function captureSelectionSnapshot(editor: Editor): SelectionSnapshot | null {
	const selection = editor.model.selection;
	const ranges = [...selection.getRanges()].map(range => new model.Range(range.start, range.end));
	if (ranges.length === 0) return null;
	return {
		ranges,
		backward: selection.isBackward,
		attributes: [...selection.getAttributes()],
	};
}

function restoreSelectionSnapshot(editor: Editor, snapshot: SelectionSnapshot | null): boolean {
	if (!snapshot) return false;
	try {
		editor.model.change(writer => {
			writer.setSelection([...snapshot.ranges], { backward: snapshot.backward });
			for (const [key] of [...editor.model.selection.getAttributes()]) writer.removeSelectionAttribute(key);
			for (const [key, value] of snapshot.attributes) writer.setSelectionAttribute(key, value);
		});
		return true;
	} catch {
		return false;
	}
}
