// SPDX-License-Identifier: MIT

export { default as AutoTextTransform } from './autotexttransform.js';
export { default as AutoTextTransformEditing } from './autotexttransformediting.js';
export {
	AUTO_TEXT_TRANSFORM_RULE_IDS,
	readAutoTextTransformConfig,
	type AutoTextTransformConfig,
	type AutoTextTransformQuotePair,
	type AutoTextTransformQuotesConfig,
	type AutoTextTransformRuleConfig,
	type AutoTextTransformRuleId,
	type ResolvedAutoTextTransformConfig,
	type TypingTransformationsConfig,
} from './config.js';
export { matchAutoTextTransform, type AutoTextTransformMatch } from './matchers.js';
