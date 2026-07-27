// SPDX-License-Identifier: MIT

import type { dataprocessor, view } from '@editor-clone/engine';
import {
	extractSerializedCommentThreads,
	injectCommentMarkerAttributes,
	stripInternalCommentMarkerAttributes,
} from './commentutils.js';
import type { SerializedCommentThread } from './types.js';

/** DataProcessor wrapper that keeps comment boundary tags as clean data tags while feeding marker metadata to upcast. */
export default class CommentsDataProcessor implements dataprocessor.DataProcessor {
	private _lastImportedThreads: SerializedCommentThread[] = [];

	constructor(readonly innerProcessor: dataprocessor.DataProcessor) {}

	get lastImportedThreads(): readonly SerializedCommentThread[] {
		return this._lastImportedThreads.map(thread => ({
			...thread,
			comments: thread.comments?.map(comment => ({ ...comment })),
		}));
	}

	toView(data: string): view.ViewDocumentFragment {
		this._lastImportedThreads = extractSerializedCommentThreads(data);
		return this.innerProcessor.toView(injectCommentMarkerAttributes(data));
	}

	toData(viewFragment: view.ViewDocumentFragment | view.ViewElement): string {
		return stripInternalCommentMarkerAttributes(this.innerProcessor.toData(viewFragment));
	}

	registerRawContentMatcher(matcher: dataprocessor.RawContentMatcher): void {
		this.innerProcessor.registerRawContentMatcher(matcher);
	}

	useFillerType(type: dataprocessor.FillerType): void {
		this.innerProcessor.useFillerType(type);
	}
}
