// SPDX-License-Identifier: MIT

import { dataprocessor, view } from '@editor-clone/engine';
import {
	applyDocumentTitleToHtml,
	extractDocumentTitleFromHtml,
	isFullPageTitleData,
	normalizeDocumentTitle,
} from './documenttitleutils.js';

export interface DocumentTitleDataProcessorOptions {
	onTitleFromData(title: string | null): void;
	getTitle(): string | null;
}

/** DataProcessor wrapper that syncs document-title metadata with full-page HTML `<title>`. */
export default class DocumentTitleDataProcessor implements dataprocessor.DataProcessor {
	private _lastInputWasFullPage = false;

	constructor(
		readonly innerProcessor: dataprocessor.DataProcessor,
		private readonly _options: DocumentTitleDataProcessorOptions,
	) {}

	toView(data: string): view.ViewDocumentFragment {
		this._lastInputWasFullPage = isFullPageTitleData(data);
		if (this._lastInputWasFullPage) {
			this._options.onTitleFromData(extractDocumentTitleFromHtml(data));
		}
		return this.innerProcessor.toView(data);
	}

	toData(viewFragment: view.ViewDocumentFragment | view.ViewElement): string {
		const title = this._options.getTitle();
		const data = this.innerProcessor.toData(viewFragment);
		const titleHtml = applyDocumentTitleToHtml(data, title);
		if (titleHtml !== data || isFullPageTitleData(data) || !this._lastInputWasFullPage) return titleHtml;

		const normalized = normalizeDocumentTitle(title);
		if (!normalized) return data;
		return applyDocumentTitleToHtml(`<html><head></head><body>${data}</body></html>`, normalized);
	}

	registerRawContentMatcher(matcher: dataprocessor.RawContentMatcher): void {
		this.innerProcessor.registerRawContentMatcher(matcher);
	}

	useFillerType(type: dataprocessor.FillerType): void {
		this.innerProcessor.useFillerType(type);
	}
}
