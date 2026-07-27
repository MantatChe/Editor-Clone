// SPDX-License-Identifier: MIT

import {
	AWARENESS_MESSAGE_TYPE,
	AWARENESS_PROTOCOL_VERSION,
	type AwarenessJsonObject,
	type AwarenessJsonValue,
	type AwarenessMessage,
	type AwarenessPosition,
	type AwarenessPresenceStatus,
	type AwarenessRange,
	type AwarenessSelection,
	type AwarenessUser,
	type AwarenessWireState,
} from './types.js';
import { AwarenessProtocolError } from './errors.js';

const MAX_PATH_LENGTH = 128;
const MAX_SELECTION_RANGES = 64;
const MAX_JSON_DEPTH = 24;
const MAX_JSON_KEYS = 10_000;
const PRESENCE_STATUSES = new Set<AwarenessPresenceStatus>(['online', 'away', 'busy']);

interface ValidationState {
	keys: number;
	seen: WeakSet<object>;
}

export function decodeAwarenessMessage(input: unknown): AwarenessMessage {
	const parsed = parseInput(input);
	return assertAwarenessMessage(parsed);
}

export function encodeAwarenessMessage(message: AwarenessMessage): string {
	return JSON.stringify(assertAwarenessMessage(message));
}

export function assertAwarenessMessage(input: unknown): AwarenessMessage {
	const message = expectRecord(input, 'message');
	expectLiteral(message.type, AWARENESS_MESSAGE_TYPE, 'message.type');
	expectLiteral(message.schemaVersion, AWARENESS_PROTOCOL_VERSION, 'message.schemaVersion');
	const kind = expectString(message.kind, 'message.kind');
	expectNonEmptyString(message.senderId, 'message.senderId');
	expectTimestamp(message.sentAt, 'message.sentAt');

	switch (kind) {
		case 'update':
			validateWireState(message.state, 'message.state');
			return message as unknown as AwarenessMessage;
		case 'sync': {
			const states = expectArray(message.states, 'message.states');
			states.forEach((state, index) => validateWireState(state, `message.states[${index}]`));
			return message as unknown as AwarenessMessage;
		}
		case 'remove': {
			const removed = expectArray(message.removedClientIds, 'message.removedClientIds');
			removed.forEach((clientId, index) => expectNonEmptyString(clientId, `message.removedClientIds[${index}]`));
			return message as unknown as AwarenessMessage;
		}
		default:
			throw invalid('unsupported-kind', 'message.kind', kind);
	}
}

export function assertAwarenessWireState(input: unknown): AwarenessWireState {
	validateWireState(input, 'state');
	return input as AwarenessWireState;
}

function parseInput(input: unknown): unknown {
	if (typeof input !== 'string') return input;
	try {
		return JSON.parse(input) as unknown;
	} catch {
		throw invalid('invalid-json', 'message', input);
	}
}

function validateWireState(input: unknown, path: string): void {
	const state = expectRecord(input, path);
	expectNonEmptyString(state.clientId, `${path}.clientId`);
	validateUser(state.user, `${path}.user`);
	validateStatus(state.status, `${path}.status`);
	if (state.cursor !== null) validatePosition(state.cursor, `${path}.cursor`);
	if (state.selection !== null) validateSelection(state.selection, `${path}.selection`);
	if (state.metadata !== undefined) validateJsonObject(state.metadata, `${path}.metadata`);
	expectTimestamp(state.updatedAt, `${path}.updatedAt`);
}

function validateUser(input: unknown, path: string): AwarenessUser {
	const user = expectRecord(input, path);
	expectNonEmptyString(user.id, `${path}.id`);
	for (const key of ['name', 'color', 'avatarUrl'] as const) {
		if (user[key] !== undefined) expectString(user[key], `${path}.${key}`);
	}
	if (user.metadata !== undefined) validateJsonObject(user.metadata, `${path}.metadata`);
	return user as unknown as AwarenessUser;
}

function validateStatus(input: unknown, path: string): void {
	const status = expectString(input, path);
	if (!PRESENCE_STATUSES.has(status as AwarenessPresenceStatus)) throw invalid('unsupported-status', path, input);
}

function validateSelection(input: unknown, path: string): AwarenessSelection {
	const selection = expectRecord(input, path);
	const ranges = expectArray(selection.ranges, `${path}.ranges`);
	if (ranges.length > MAX_SELECTION_RANGES) throw invalid('too-many-ranges', `${path}.ranges`, ranges.length);
	ranges.forEach((range, index) => validateRange(range, `${path}.ranges[${index}]`));
	expectBoolean(selection.isBackward, `${path}.isBackward`);
	return selection as unknown as AwarenessSelection;
}

function validateRange(input: unknown, path: string): AwarenessRange {
	const range = expectRecord(input, path);
	const start = validatePosition(range.start, `${path}.start`);
	const end = validatePosition(range.end, `${path}.end`);
	if (start.rootName !== end.rootName) throw invalid('range-crosses-roots', path, range);
	return range as unknown as AwarenessRange;
}

function validatePosition(input: unknown, path: string): AwarenessPosition {
	const position = expectRecord(input, path);
	expectNonEmptyString(position.rootName, `${path}.rootName`);
	const segments = expectArray(position.path, `${path}.path`);
	if (segments.length === 0 || segments.length > MAX_PATH_LENGTH) {
		throw invalid('invalid-path-length', `${path}.path`, segments.length);
	}
	segments.forEach((segment, index) => {
		if (!Number.isInteger(segment) || (segment as number) < 0) {
			throw invalid('invalid-path-segment', `${path}.path[${index}]`, segment);
		}
	});
	return position as unknown as AwarenessPosition;
}

function validateJsonObject(input: unknown, path: string): AwarenessJsonObject {
	const state: ValidationState = { keys: 0, seen: new WeakSet() };
	validateJson(input, path, 0, state);
	if (!isRecord(input)) throw invalid('expected-object', path, input);
	return input as AwarenessJsonObject;
}

function validateJson(input: unknown, path: string, depth: number, state: ValidationState): AwarenessJsonValue {
	if (depth > MAX_JSON_DEPTH) throw invalid('json-too-deep', path, input);
	if (input === null || typeof input === 'string' || typeof input === 'boolean') return input;
	if (typeof input === 'number') {
		if (!Number.isFinite(input)) throw invalid('non-finite-number', path, input);
		return input;
	}
	if (Array.isArray(input)) {
		for (let index = 0; index < input.length; index++)
			validateJson(input[index], `${path}[${index}]`, depth + 1, state);
		return input as AwarenessJsonValue;
	}
	if (isRecord(input)) {
		if (state.seen.has(input)) throw invalid('json-cycle', path, input);
		state.seen.add(input);
		for (const [key, value] of Object.entries(input)) {
			state.keys += 1;
			if (state.keys > MAX_JSON_KEYS) throw invalid('too-many-json-keys', path, state.keys);
			if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
				throw invalid('unsafe-key', `${path}.${key}`, key);
			}
			validateJson(value, `${path}.${key}`, depth + 1, state);
		}
		state.seen.delete(input);
		return input as AwarenessJsonValue;
	}
	throw invalid('unsupported-json-value', path, input);
}

function expectRecord(input: unknown, path: string): Record<string, unknown> {
	if (!isRecord(input)) throw invalid('expected-object', path, input);
	return input;
}

function expectArray(input: unknown, path: string): unknown[] {
	if (!Array.isArray(input)) throw invalid('expected-array', path, input);
	return input;
}

function expectString(input: unknown, path: string): string {
	if (typeof input !== 'string') throw invalid('expected-string', path, input);
	return input;
}

function expectNonEmptyString(input: unknown, path: string): string {
	const value = expectString(input, path);
	if (value.length === 0) throw invalid('expected-non-empty-string', path, input);
	return value;
}

function expectBoolean(input: unknown, path: string): boolean {
	if (typeof input !== 'boolean') throw invalid('expected-boolean', path, input);
	return input;
}

function expectTimestamp(input: unknown, path: string): number {
	if (!Number.isInteger(input) || (input as number) < 0) throw invalid('expected-timestamp', path, input);
	return input as number;
}

function expectLiteral(input: unknown, expected: unknown, path: string): void {
	if (input !== expected) throw invalid('unexpected-literal', path, input);
}

function isRecord(input: unknown): input is Record<string, unknown> {
	return typeof input === 'object' && input !== null && !Array.isArray(input);
}

function invalid(reason: string, path: string, value?: unknown): AwarenessProtocolError {
	return new AwarenessProtocolError(reason, path, value);
}
