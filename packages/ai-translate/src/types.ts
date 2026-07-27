// SPDX-License-Identifier: MIT

import type { AiGenerateOptions, AiProvider } from '@editor-clone/ai-core';
import type { Editor } from '@editor-clone/core';
import type { SuggestionUser } from '@editor-clone/track-changes';

export type AiTranslateScope = 'document' | 'selection';
export type AiTranslateSegmentStatus = 'pending' | 'accepted' | 'rejected' | 'skipped' | 'failed';
export type AiTranslateSessionState = 'idle' | 'running' | 'done' | 'failed';
export type AiTranslateUser = SuggestionUser;

export interface AiTranslateConfig {
	readonly provider?: AiProvider;
	readonly targetLanguage?: string;
	readonly sourceLanguage?: string;
	readonly systemPrompt?: string;
	readonly streamOptions?: AiGenerateOptions;
	readonly maxSegments?: number;
	readonly currentUser?: Partial<AiTranslateUser>;
	readonly onChange?: (snapshot: AiTranslateSessionSnapshot) => void;
}

export interface AiTranslateRunOptions {
	readonly provider?: AiProvider;
	readonly targetLanguage?: string;
	readonly sourceLanguage?: string;
	readonly systemPrompt?: string;
	readonly options?: AiGenerateOptions;
	readonly scope?: AiTranslateScope;
	readonly maxSegments?: number;
	readonly currentUser?: Partial<AiTranslateUser>;
}

export interface AiTranslateResolveOptions {
	readonly segmentId?: string;
}

export interface AiTranslateSourceSegment {
	readonly id: string;
	readonly text: string;
}

export interface AiTranslateResultInput {
	readonly id: string;
	readonly translatedText: string;
}

export interface AiTranslateSegment extends AiTranslateSourceSegment {
	readonly translatedText?: string;
	readonly status: AiTranslateSegmentStatus;
	readonly suggestionIds: readonly string[];
	readonly reason?: string;
}

export interface AiTranslatePromptContext {
	readonly editor: Editor;
	readonly data: string;
	readonly sourceLanguage?: string;
	readonly targetLanguage: string;
	readonly segments: readonly AiTranslateSourceSegment[];
	readonly systemPrompt?: string;
}

export interface AiTranslateSessionSnapshot {
	readonly id: string;
	readonly state: AiTranslateSessionState;
	readonly targetLanguage?: string;
	readonly sourceLanguage?: string;
	readonly scope?: AiTranslateScope;
	readonly segments: readonly AiTranslateSegment[];
	readonly rawResponse?: string;
	readonly error?: unknown;
}
