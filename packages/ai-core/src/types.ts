// SPDX-License-Identifier: MIT

export type MaybePromise<T> = T | Promise<T>;

export type AiMessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface AiMessage {
	readonly role: AiMessageRole;
	readonly content: string;
	readonly name?: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
}

export type AiPrompt = string | readonly AiMessage[];

export interface TextChunk {
	readonly text: string;
	readonly index?: number;
	readonly done?: boolean;
	readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface AiGenerateOptions {
	readonly model?: string;
	readonly temperature?: number;
	readonly maxTokens?: number;
	readonly stop?: string | readonly string[];
	readonly signal?: AbortSignal;
	readonly rateLimitKey?: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
	readonly [key: string]: unknown;
}

export interface AiProvider {
	generate(prompt: AiPrompt, options?: AiGenerateOptions): AsyncIterable<TextChunk>;
}

export interface AiGenerateContext {
	readonly prompt: AiPrompt;
	readonly options: AiGenerateOptions;
	readonly requestId: string;
	readonly rateLimitKey: string;
}

export interface AiGenerateOutcome {
	readonly chunks: number;
	readonly characters: number;
	readonly completed: boolean;
}

export interface AiRateLimiter {
	beforeGenerate(context: AiGenerateContext): MaybePromise<void>;
	afterGenerate?(context: AiGenerateContext, outcome: AiGenerateOutcome): MaybePromise<void>;
	onError?(context: AiGenerateContext, error: unknown): MaybePromise<void>;
}

export type AuthTokenProvider = (context: AiGenerateContext) => MaybePromise<string | null | undefined>;

export interface AiProviderRegistryEntry {
	readonly id: string;
	readonly provider: AiProvider;
	readonly label?: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
}
