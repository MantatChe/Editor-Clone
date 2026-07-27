// SPDX-License-Identifier: MIT

export { default as AiTranslate } from './aitranslate.js';
export { default as AiTranslateEditing } from './aitranslateediting.js';
export { default as AiTranslateRunCommand } from './aitranslateruncommand.js';
export { default as AiTranslateAcceptCommand } from './aitranslateacceptcommand.js';
export { default as AiTranslateRejectCommand } from './aitranslaterejectcommand.js';
export { AiTranslateSession } from './aitranslatesession.js';
export { buildAiTranslatePrompt } from './prompt.js';
export { parseAiTranslateResponse } from './parser.js';
export { collectAiTranslateTextSegments } from './textsegments.js';
export { preserveTranslationWhitespace } from './whitespace.js';
export {
	AI_TRANSLATE_ACCEPT_COMMAND,
	AI_TRANSLATE_REJECT_COMMAND,
	AI_TRANSLATE_RUN_COMMAND,
	DEFAULT_AI_TRANSLATE_MAX_SEGMENTS,
	DEFAULT_AI_TRANSLATE_SYSTEM_PROMPT,
	DEFAULT_AI_TRANSLATE_TARGET_LANGUAGE,
	DEFAULT_AI_TRANSLATE_USER,
} from './constants.js';
export type {
	AiTranslateConfig,
	AiTranslatePromptContext,
	AiTranslateResolveOptions,
	AiTranslateResultInput,
	AiTranslateRunOptions,
	AiTranslateScope,
	AiTranslateSegment,
	AiTranslateSegmentStatus,
	AiTranslateSessionSnapshot,
	AiTranslateSessionState,
	AiTranslateSourceSegment,
	AiTranslateUser,
} from './types.js';
export type { AiTranslateTextSegment } from './textsegments.js';
