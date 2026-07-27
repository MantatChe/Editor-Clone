// SPDX-License-Identifier: MIT

import type { ViewDocumentFragment } from '../view/documentfragment.js';
import type ViewElement from '../view/element.js';

/**
 * Matcher predicate for elements whose children should be preserved as raw
 * text instead of being parsed as HTML.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html
 */
export type RawContentMatcher = (elementName: string) => boolean;

export type FillerType = 'default' | 'marked';

/**
 * Data pipeline processor contract (architecture Ch. 7.1).
 *
 * Implementations convert between a serialized data string and a throwaway
 * view {@link ViewDocumentFragment}.
 *
 * @remarks
 * Ingest (`toView`) must sanitize untrusted HTML. Egress (`toData`) serializes
 * engine-controlled view trees and is intentionally **not** re-sanitized.
 */
export interface DataProcessor {
	toView(data: string): ViewDocumentFragment;
	toData(viewFragment: ViewDocumentFragment | ViewElement): string;
	registerRawContentMatcher(matcher: RawContentMatcher): void;
	useFillerType(type: FillerType): void;
}
