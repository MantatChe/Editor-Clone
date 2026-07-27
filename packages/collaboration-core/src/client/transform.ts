// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import type {
	CollaborationAcceptedOperation,
	CollaborationOperationTransformer,
	CollaborationQueuedOperation,
	CollaborationSerializedOperation,
} from './types.js';
import { cloneSerializedOperation } from './validation.js';

export interface CollaborationTransformOptions {
	readonly document: model.Document;
	readonly localClientId: string;
	readonly acceptedClientId: string;
}

export function transformSerializedOperation(
	pending: CollaborationSerializedOperation,
	accepted: CollaborationSerializedOperation,
	options: CollaborationTransformOptions,
): CollaborationSerializedOperation[] {
	const pendingOperation = model.operation.OperationFactory.fromJSON(pending, options.document);
	const acceptedOperation = model.operation.OperationFactory.fromJSON(accepted, options.document);
	const transformed = model.operation.transform(pendingOperation, acceptedOperation, {
		aIsStrong: compareClientIds(options.localClientId, options.acceptedClientId) > 0,
	});
	return transformed.map(operation => operation.toJSON());
}

export function createDocumentOperationTransformer(
	document: model.Document,
	localClientId: string,
): CollaborationOperationTransformer {
	return (pending: CollaborationQueuedOperation, accepted: CollaborationAcceptedOperation) =>
		transformSerializedOperation(pending.operation, accepted.operation, {
			document,
			localClientId,
			acceptedClientId: accepted.clientId,
		});
}

export function cloneOperationTransformer(): CollaborationOperationTransformer {
	return (pending: CollaborationQueuedOperation) => [cloneSerializedOperation(pending.operation)];
}

function compareClientIds(a: string, b: string): number {
	return a.localeCompare(b);
}
