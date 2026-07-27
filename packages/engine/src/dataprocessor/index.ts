// SPDX-License-Identifier: MIT

export type { DataProcessor, FillerType, RawContentMatcher } from './dataprocessor.js';
export { default as HtmlDataProcessor } from './htmldataprocessor.js';
export type { HtmlContentFilterRule, HtmlDataProcessorOptions } from './htmldataprocessor.js';
export {
	DEFAULT_DATA_INPUT_LIMITS,
	assertHtmlInputWithinLimits,
	assertStringSizeWithinLimit,
	assertViewFragmentWithinLimits,
	normalizeDataInputLimits,
} from './inputlimits.js';
export type { DataInputLimitOverrides, DataInputLimits } from './inputlimits.js';
export { HtmlWriter, escapeAttribute, escapeText } from './htmlwriter.js';
export {
	HTML_COMMENT_DATA_ATTR,
	HTML_COMMENT_PLACEHOLDER_ATTR,
	HTML_COMMENT_VIEW,
	decodeHtmlCommentAttribute,
	encodeHtmlComments,
	formatHtmlComment,
	isConditionalHtmlComment,
} from './htmlcommentutils.js';
