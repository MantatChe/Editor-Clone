// SPDX-License-Identifier: MIT

import { dataprocessor, view } from '@editor-clone/engine';
import { htmlToMarkdown } from './htmltomarkdown.js';
import { parseMarkdownToHtml } from './parsemarkdowntohtml.js';

/**
 * Markdown data processor: `marked` for ingest, custom serializer for egress.
 *
 * Ingest converts Markdown to HTML and delegates to the engine HTML processor.
 * Egress serializes view to HTML, then HTML to Markdown.
 */
export default class MarkdownDataProcessor implements dataprocessor.DataProcessor {
	private readonly _htmlProcessor = new dataprocessor.HtmlDataProcessor();

	toView(markdown: string): view.ViewDocumentFragment {
		if (!markdown) return this._htmlProcessor.toView('');
		return this._htmlProcessor.toView(parseMarkdownToHtml(markdown));
	}

	toData(viewFragment: view.ViewDocumentFragment | view.ViewElement): string {
		const html = this._htmlProcessor.toData(viewFragment);
		return htmlToMarkdown(html);
	}

	registerRawContentMatcher(matcher: dataprocessor.RawContentMatcher): void {
		this._htmlProcessor.registerRawContentMatcher(matcher);
	}

	useFillerType(type: dataprocessor.FillerType): void {
		this._htmlProcessor.useFillerType(type);
	}

	/** Exposes the wrapped HTML processor for feature hooks (e.g. comment preservation). */
	get htmlProcessor(): dataprocessor.HtmlDataProcessor {
		return this._htmlProcessor;
	}
}
