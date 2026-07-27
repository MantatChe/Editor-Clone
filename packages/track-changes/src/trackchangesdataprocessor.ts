// SPDX-License-Identifier: MIT

import type { dataprocessor, view } from '@editor-clone/engine';
import {
	extractSerializedSuggestions,
	injectSuggestionMarkerAttributes,
	stripInternalSuggestionMarkerAttributes,
} from './suggestionutils.js';
import type { SerializedSuggestion } from './types.js';

/** DataProcessor wrapper that maps clean suggestion boundary tags to data markers for upcast. */
export default class TrackChangesDataProcessor implements dataprocessor.DataProcessor {
	private _lastImportedSuggestions: SerializedSuggestion[] = [];

	constructor(readonly innerProcessor: dataprocessor.DataProcessor) {}

	get lastImportedSuggestions(): readonly SerializedSuggestion[] {
		return this._lastImportedSuggestions.map(suggestion => ({
			...suggestion,
			author: suggestion.author ? { ...suggestion.author } : undefined,
			conflictsWith: suggestion.conflictsWith ? [...suggestion.conflictsWith] : undefined,
		}));
	}

	toView(data: string): view.ViewDocumentFragment {
		this._lastImportedSuggestions = extractSerializedSuggestions(data);
		return this.innerProcessor.toView(injectSuggestionMarkerAttributes(data));
	}

	toData(viewFragment: view.ViewDocumentFragment | view.ViewElement): string {
		return stripInternalSuggestionMarkerAttributes(this.innerProcessor.toData(viewFragment));
	}

	registerRawContentMatcher(matcher: dataprocessor.RawContentMatcher): void {
		this.innerProcessor.registerRawContentMatcher(matcher);
	}

	useFillerType(type: dataprocessor.FillerType): void {
		this.innerProcessor.useFillerType(type);
	}
}
