// SPDX-License-Identifier: MIT

import { mergeAsyncCollaborationStateSet } from './merge.js';
import { normalizeAsyncCollaborationState } from './normalization.js';
import {
	ASYNC_COLLABORATION_STATE_ATTR,
	ASYNC_COLLABORATION_TAG,
	type AsyncCollaborationExtractionResult,
	type AsyncCollaborationLoadResult,
	type AsyncCollaborationMergeResult,
	type AsyncCollaborationSaveOptions,
	type AsyncCollaborationState,
	type AsyncCollaborationEnvelopeError,
	type NormalizedAsyncCollaborationState,
} from './types.js';

const ENVELOPE_PATTERN = /<editor-async-collaboration\b[^>]*(?:>\s*<\/editor-async-collaboration\s*>|\/?>)/gi;
const BODY_CLOSE_PATTERN = /<\/body\s*>/i;

export function serializeAsyncCollaborationEnvelope(state: AsyncCollaborationState): string {
	const encoded = encodeState(normalizeAsyncCollaborationState(state));
	return `<${ASYNC_COLLABORATION_TAG} ${ASYNC_COLLABORATION_STATE_ATTR}="${encoded}"></${ASYNC_COLLABORATION_TAG}>`;
}

export function saveAsyncCollaborationData(
	serializedData: string,
	state: AsyncCollaborationState,
	options: AsyncCollaborationSaveOptions = {},
): string {
	const cleaned = stripAsyncCollaborationEnvelopes(serializedData);
	const normalized = normalizeAsyncCollaborationState({
		...state,
		savedAt: state.savedAt ?? options.now?.().toISOString(),
	});
	const envelope = serializeAsyncCollaborationEnvelope(normalized);
	if (options.placement === 'body-end' || BODY_CLOSE_PATTERN.test(cleaned)) {
		return cleaned.replace(BODY_CLOSE_PATTERN, `${envelope}</body>`);
	}
	return `${cleaned}${envelope}`;
}

export function extractAsyncCollaborationData(serializedData: string): AsyncCollaborationExtractionResult {
	const states: NormalizedAsyncCollaborationState[] = [];
	const errors: AsyncCollaborationEnvelopeError[] = [];
	let index = 0;
	const data = serializedData.replace(ENVELOPE_PATTERN, match => {
		const attr = readAttribute(match, ASYNC_COLLABORATION_STATE_ATTR);
		if (!attr) {
			errors.push({ index, message: 'Async collaboration envelope is missing data-state.' });
			index++;
			return '';
		}
		try {
			states.push(decodeState(attr));
		} catch (error) {
			errors.push({
				index,
				message: error instanceof Error ? error.message : 'Invalid async collaboration envelope.',
			});
		}
		index++;
		return '';
	});
	return { data, states, errors };
}

export function stripAsyncCollaborationEnvelopes(serializedData: string): string {
	return serializedData.replace(ENVELOPE_PATTERN, '');
}

export function loadAsyncCollaborationData(
	serializedData: string,
	localState?: AsyncCollaborationState,
): AsyncCollaborationLoadResult {
	const extracted = extractAsyncCollaborationData(serializedData);
	const merged = mergeAsyncCollaborationStateSet([localState, ...extracted.states]);
	const envelopeConflicts = extracted.errors.map(error => ({
		kind: 'invalid-envelope' as const,
		message: `Envelope ${error.index}: ${error.message}`,
	}));
	return {
		data: extracted.data,
		state: merged.state,
		embeddedStates: extracted.states,
		errors: extracted.errors,
		conflicts: [...envelopeConflicts, ...merged.conflicts],
	};
}

export function mergeAsyncCollaborationData(
	primarySerializedData: string,
	incomingSerializedData: string,
	localState?: AsyncCollaborationState,
	options: AsyncCollaborationSaveOptions = {},
): AsyncCollaborationMergeResult {
	const primary = extractAsyncCollaborationData(primarySerializedData);
	const incoming = extractAsyncCollaborationData(incomingSerializedData);
	const merged = mergeAsyncCollaborationStateSet([localState, ...primary.states, ...incoming.states]);
	const errors = [...primary.errors, ...incoming.errors];
	const envelopeConflicts = errors.map(error => ({
		kind: 'invalid-envelope' as const,
		message: `Envelope ${error.index}: ${error.message}`,
	}));
	return {
		primaryData: primary.data,
		incomingData: incoming.data,
		data: saveAsyncCollaborationData(primary.data, merged.state, options),
		state: merged.state,
		embeddedStates: [...primary.states, ...incoming.states],
		errors,
		conflicts: [...envelopeConflicts, ...merged.conflicts],
	};
}

function encodeState(state: NormalizedAsyncCollaborationState): string {
	return encodeURIComponent(JSON.stringify(state));
}

function decodeState(value: string): NormalizedAsyncCollaborationState {
	try {
		return normalizeAsyncCollaborationState(
			JSON.parse(decodeURIComponent(unescapeAttribute(value))) as AsyncCollaborationState,
		);
	} catch (error) {
		throw new Error(
			error instanceof Error
				? `Invalid async collaboration state: ${error.message}`
				: 'Invalid async collaboration state.',
		);
	}
}

function readAttribute(tag: string, name: string): string | null {
	const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const pattern = new RegExp(`${escaped}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
	const match = tag.match(pattern);
	return match?.[2] ?? match?.[3] ?? match?.[4] ?? null;
}

function unescapeAttribute(value: string): string {
	return value
		.replace(/&quot;/g, '"')
		.replace(/&#34;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&');
}
