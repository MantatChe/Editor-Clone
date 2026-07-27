// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	type CollaborationAcceptedOperation,
	type CollaborationClientMessage,
	type CollaborationMessage,
	type CollaborationPendingWireOperation,
	type CollaborationServerMessage,
	type CollaborationSerializedOperation,
} from './types.js';
import { CollaborationProtocolError } from './errors.js';

export function decodeCollaborationMessage(input: unknown): CollaborationMessage {
	const parsed = parseInput(input);
	return assertCollaborationMessage(parsed);
}

export function encodeCollaborationMessage(message: CollaborationMessage): string {
	return JSON.stringify(assertCollaborationMessage(message));
}

export function assertCollaborationClientMessage(input: unknown): CollaborationClientMessage {
	const message = assertCollaborationMessage(input);
	if (message.kind !== 'hello' && message.kind !== 'operation' && message.kind !== 'catchup') {
		throw invalid('expected-client-message', 'message.kind', message.kind);
	}
	if (message.kind === 'operation') expectNonEmptyString(message.requestId, 'message.requestId');
	if (message.kind === 'operation' && 'serverVersion' in message) {
		throw invalid(
			'expected-client-operation',
			'message.serverVersion',
			(message as { readonly serverVersion?: unknown }).serverVersion,
		);
	}
	if (message.kind === 'catchup' && !('sinceVersion' in message)) {
		throw invalid('expected-client-catchup', 'message.kind', message.kind);
	}
	return message as CollaborationClientMessage;
}

export function assertCollaborationServerMessage(input: unknown): CollaborationServerMessage {
	const message = assertCollaborationMessage(input);
	if (
		message.kind !== 'ready' &&
		message.kind !== 'ack' &&
		message.kind !== 'operation' &&
		message.kind !== 'catchup' &&
		message.kind !== 'error'
	) {
		throw invalid('expected-server-message', 'message.kind', message.kind);
	}
	if (message.kind === 'operation') {
		expectVersion((message as { readonly serverVersion?: unknown }).serverVersion, 'message.serverVersion');
	}
	if (message.kind === 'catchup' && 'sinceVersion' in message) {
		throw invalid('expected-server-catchup', 'message.sinceVersion', message.sinceVersion);
	}
	return message as CollaborationServerMessage;
}

export function assertCollaborationMessage(input: unknown): CollaborationMessage {
	const message = expectRecord(input, 'message');
	expectLiteral(message.type, COLLABORATION_MESSAGE_TYPE, 'message.type');
	expectLiteral(message.schemaVersion, COLLABORATION_PROTOCOL_VERSION, 'message.schemaVersion');
	const kind = expectString(message.kind, 'message.kind');
	expectNonEmptyString(message.documentId, 'message.documentId');
	expectNonEmptyString(message.clientId, 'message.clientId');
	expectTimestamp(message.sentAt, 'message.sentAt');

	switch (kind) {
		case 'hello':
			expectNonEmptyString(message.sessionId, 'message.sessionId');
			expectVersion(message.lastKnownVersion, 'message.lastKnownVersion');
			expectArray(message.pending, 'message.pending').forEach((item, index) =>
				validatePendingWireOperation(item, `message.pending[${index}]`),
			);
			return message as unknown as CollaborationMessage;
		case 'operation':
			expectOptionalNonEmptyString(message.requestId, 'message.requestId');
			expectOptionalNonEmptyString(message.parentRequestId, 'message.parentRequestId');
			expectVersion(message.baseVersion, 'message.baseVersion');
			validateSerializedOperation(message.operation, 'message.operation');
			if ('serverVersion' in message) expectVersion(message.serverVersion, 'message.serverVersion');
			return message as unknown as CollaborationMessage;
		case 'catchup':
			if ('sinceVersion' in message) {
				expectVersion(message.sinceVersion, 'message.sinceVersion');
				return message as unknown as CollaborationMessage;
			}
			expectVersion(message.baseVersion, 'message.baseVersion');
			expectVersion(message.serverVersion, 'message.serverVersion');
			expectArray(message.operations, 'message.operations').forEach((item, index) =>
				validateAcceptedOperation(item, `message.operations[${index}]`),
			);
			return message as unknown as CollaborationMessage;
		case 'ready':
			expectVersion(message.serverVersion, 'message.serverVersion');
			expectOptionalNonEmptyString(message.sessionId, 'message.sessionId');
			return message as unknown as CollaborationMessage;
		case 'ack':
			expectNonEmptyString(message.requestId, 'message.requestId');
			expectOptionalNonEmptyString(message.parentRequestId, 'message.parentRequestId');
			expectVersion(message.baseVersion, 'message.baseVersion');
			expectVersion(message.serverVersion, 'message.serverVersion');
			if (message.operation !== undefined) validateSerializedOperation(message.operation, 'message.operation');
			return message as unknown as CollaborationMessage;
		case 'error':
			expectNonEmptyString(message.code, 'message.code');
			expectNonEmptyString(message.message, 'message.message');
			if (message.retryable !== undefined) expectBoolean(message.retryable, 'message.retryable');
			return message as unknown as CollaborationMessage;
		default:
			throw invalid('unsupported-kind', 'message.kind', kind);
	}
}

export function cloneSerializedOperation(
	operation: CollaborationSerializedOperation,
): CollaborationSerializedOperation {
	return validateSerializedOperation(JSON.parse(JSON.stringify(operation)) as unknown, 'operation');
}

export function cloneQueuedWireOperation(
	operation: CollaborationPendingWireOperation,
): CollaborationPendingWireOperation {
	return {
		...operation,
		operation: cloneSerializedOperation(operation.operation),
	};
}

export function cloneAcceptedOperation(operation: CollaborationAcceptedOperation): CollaborationAcceptedOperation {
	return {
		...operation,
		operation: cloneSerializedOperation(operation.operation),
	};
}

function parseInput(input: unknown): unknown {
	if (typeof input !== 'string') return input;
	try {
		return JSON.parse(input) as unknown;
	} catch {
		throw invalid('invalid-json', 'message', input);
	}
}

function validatePendingWireOperation(input: unknown, path: string): CollaborationPendingWireOperation {
	const item = expectRecord(input, path);
	expectNonEmptyString(item.requestId, `${path}.requestId`);
	expectOptionalNonEmptyString(item.parentRequestId, `${path}.parentRequestId`);
	expectNonEmptyString(item.clientId, `${path}.clientId`);
	expectVersion(item.baseVersion, `${path}.baseVersion`);
	validateSerializedOperation(item.operation, `${path}.operation`);
	return item as unknown as CollaborationPendingWireOperation;
}

function validateAcceptedOperation(input: unknown, path: string): CollaborationAcceptedOperation {
	const item = validatePendingWireOperation(input, path) as CollaborationAcceptedOperation;
	expectVersion((input as { readonly serverVersion?: unknown }).serverVersion, `${path}.serverVersion`);
	return item;
}

function validateSerializedOperation(input: unknown, path: string): CollaborationSerializedOperation {
	try {
		return model.operation.assertSerializedOperation(input);
	} catch (error) {
		throw invalid('invalid-operation', path, error instanceof Error ? error.message : input);
	}
}

function expectRecord(input: unknown, path: string): Record<string, unknown> {
	if (typeof input !== 'object' || input === null || Array.isArray(input))
		throw invalid('expected-object', path, input);
	return input as Record<string, unknown>;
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

function expectOptionalNonEmptyString(input: unknown, path: string): void {
	if (input !== undefined) expectNonEmptyString(input, path);
}

function expectBoolean(input: unknown, path: string): boolean {
	if (typeof input !== 'boolean') throw invalid('expected-boolean', path, input);
	return input;
}

function expectTimestamp(input: unknown, path: string): number {
	if (!Number.isInteger(input) || (input as number) < 0) throw invalid('expected-timestamp', path, input);
	return input as number;
}

function expectVersion(input: unknown, path: string): number {
	if (!Number.isInteger(input) || (input as number) < 0) throw invalid('expected-version', path, input);
	return input as number;
}

function expectLiteral(input: unknown, expected: unknown, path: string): void {
	if (input !== expected) throw invalid('unexpected-literal', path, input);
}

function invalid(reason: string, path: string, value?: unknown): CollaborationProtocolError {
	return new CollaborationProtocolError(reason, path, value);
}
