// SPDX-License-Identifier: MIT

export type SuggestionType = 'insertion' | 'deletion' | 'attribute';
export type SuggestionStatus = 'pending' | 'accepted' | 'rejected';

export interface SuggestionUser {
	readonly id: string;
	readonly name: string;
	readonly color?: string;
}

export interface Suggestion {
	readonly id: string;
	readonly type: SuggestionType;
	readonly status: SuggestionStatus;
	readonly author: SuggestionUser;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly originalText?: string;
	readonly proposedText?: string;
	readonly conflictsWith: readonly string[];
	readonly resolution?: string;
}

export interface SuggestionInput {
	readonly id?: string;
	readonly type: SuggestionType;
	readonly status?: SuggestionStatus;
	readonly author?: Partial<SuggestionUser>;
	readonly createdAt?: string;
	readonly updatedAt?: string;
	readonly originalText?: string;
	readonly proposedText?: string;
	readonly conflictsWith?: readonly string[];
	readonly resolution?: string;
}

export interface SerializedSuggestion {
	readonly id: string;
	readonly type: SuggestionType;
	readonly status?: SuggestionStatus;
	readonly author?: Partial<SuggestionUser>;
	readonly createdAt?: string;
	readonly updatedAt?: string;
	readonly originalText?: string;
	readonly proposedText?: string;
	readonly conflictsWith?: readonly string[];
	readonly resolution?: string;
}

export interface TrackChangesConfig {
	readonly container?: HTMLElement | null;
	readonly currentUser?: Partial<SuggestionUser>;
	readonly enabled?: boolean;
	readonly onChange?: (suggestions: readonly Suggestion[]) => void;
}
