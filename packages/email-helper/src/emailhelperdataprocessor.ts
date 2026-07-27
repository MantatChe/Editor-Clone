// SPDX-License-Identifier: MIT

import { dataprocessor, view } from '@editor-clone/engine';
import { inlineEmailStyles, type EmailInlineStyleOptions } from './inlinestyles.js';

export interface EmailHelperDataProcessorOptions extends EmailInlineStyleOptions {
	readonly enabled?: boolean;
}

/** DataProcessor wrapper that applies email inline-style hooks during HTML export. */
export default class EmailHelperDataProcessor implements dataprocessor.DataProcessor {
	constructor(
		readonly innerProcessor: dataprocessor.DataProcessor,
		private readonly _options: EmailHelperDataProcessorOptions = {},
	) {}

	toView(data: string): view.ViewDocumentFragment {
		return this.innerProcessor.toView(data);
	}

	toData(viewFragment: view.ViewDocumentFragment | view.ViewElement): string {
		const html = this.innerProcessor.toData(viewFragment);
		return this._options.enabled === false ? html : inlineEmailStyles(html, this._options);
	}

	registerRawContentMatcher(matcher: dataprocessor.RawContentMatcher): void {
		this.innerProcessor.registerRawContentMatcher(matcher);
	}

	useFillerType(type: dataprocessor.FillerType): void {
		this.innerProcessor.useFillerType(type);
	}
}
