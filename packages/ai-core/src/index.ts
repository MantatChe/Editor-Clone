// SPDX-License-Identifier: MIT

export { staticTokenProvider, headerTokenProvider, resolveAuthHeaders } from './auth.js';
export { AiAbortError, AiProviderError, AiRateLimitError } from './errors.js';
export {
	HttpStreamingAiProvider,
	type HttpAiRequestBuildResult,
	type HttpStreamingAiProviderConfig,
} from './http-provider.js';
export { mergeSystemPrompt, normalizePromptMessages, promptToText } from './prompt.js';
export { AiProviderRegistry } from './registry.js';
export {
	createRateLimitHook,
	TokenBucketRateLimiter,
	type RateLimitHookOptions,
	type TokenBucketRateLimiterOptions,
} from './rate-limit.js';
export {
	extractJsonText,
	readJsonLinesText,
	readPlainText,
	readSseJsonText,
	type JsonTextStreamOptions,
	type SseJsonTextStreamOptions,
} from './stream.js';
export type {
	AiGenerateContext,
	AiGenerateOptions,
	AiGenerateOutcome,
	AiMessage,
	AiMessageRole,
	AiPrompt,
	AiProvider,
	AiProviderRegistryEntry,
	AiRateLimiter,
	AuthTokenProvider,
	MaybePromise,
	TextChunk,
} from './types.js';
