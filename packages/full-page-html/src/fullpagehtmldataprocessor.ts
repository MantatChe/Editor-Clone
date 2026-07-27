// SPDX-License-Identifier: MIT

import { dataprocessor, view } from '@editor-clone/engine';
import { EMPTY_FULL_PAGE_SNAPSHOT, type FullPageSnapshot } from './fullpagesnapshot.js';
import { parseFullPageHtml } from './parsefullpagehtml.js';
import { serializeFullPageHtml } from './serializefullpagehtml.js';

/**
 * Full-page HTML data processor: preserves `<html>`, `<head>`, and `<body>` envelope
 * while routing only body content through the HTML upcast/downcast pipeline.
 */
export default class FullPageHtmlDataProcessor implements dataprocessor.DataProcessor {
	private readonly _htmlProcessor = new dataprocessor.HtmlDataProcessor();
	private _snapshot: FullPageSnapshot = EMPTY_FULL_PAGE_SNAPSHOT;

	toView(data: string): view.ViewDocumentFragment {
		const parsed = parseFullPageHtml(data);
		this._snapshot = parsed.snapshot;
		if (!parsed.bodyHtml) {
			return this._htmlProcessor.toView('');
		}
		return this._htmlProcessor.toView(parsed.bodyHtml);
	}

	toData(viewFragment: view.ViewDocumentFragment | view.ViewElement): string {
		const bodyHtml = this._htmlProcessor.toData(viewFragment);
		return serializeFullPageHtml(this._snapshot, bodyHtml);
	}

	registerRawContentMatcher(matcher: dataprocessor.RawContentMatcher): void {
		this._htmlProcessor.registerRawContentMatcher(matcher);
	}

	useFillerType(type: dataprocessor.FillerType): void {
		this._htmlProcessor.useFillerType(type);
	}

	/** Exposes the wrapped HTML processor for feature hooks. */
	get htmlProcessor(): dataprocessor.HtmlDataProcessor {
		return this._htmlProcessor;
	}

	/** Current preserved head/html envelope for diagnostics and tests. */
	get snapshot(): FullPageSnapshot {
		return this._snapshot;
	}
}
