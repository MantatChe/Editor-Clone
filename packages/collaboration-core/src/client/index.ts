// SPDX-License-Identifier: MIT

export { CollaborationClient } from './client.js';
export { CollaborationProtocolError } from './errors.js';
export {
	assertCollaborationClientMessage,
	assertCollaborationMessage,
	assertCollaborationServerMessage,
	cloneAcceptedOperation,
	cloneQueuedWireOperation,
	cloneSerializedOperation,
	decodeCollaborationMessage,
	encodeCollaborationMessage,
} from './validation.js';
export {
	cloneOperationTransformer,
	createDocumentOperationTransformer,
	transformSerializedOperation,
	type CollaborationTransformOptions,
} from './transform.js';
export {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	type CollaborationAcceptedOperation,
	type CollaborationAckEvent,
	type CollaborationAckMessage,
	type CollaborationCatchUpMessage,
	type CollaborationCatchUpRequestMessage,
	type CollaborationClientMessage,
	type CollaborationClientMessageKind,
	type CollaborationClientOptions,
	type CollaborationConnectionState,
	type CollaborationErrorEvent,
	type CollaborationErrorMessage,
	type CollaborationHelloMessage,
	type CollaborationMessage,
	type CollaborationMessageBase,
	type CollaborationMessageKind,
	type CollaborationOperationMessage,
	type CollaborationOperationTransformer,
	type CollaborationPendingWireOperation,
	type CollaborationQueuedOperation,
	type CollaborationReadyEvent,
	type CollaborationReadyMessage,
	type CollaborationRemoteOperationEvent,
	type CollaborationRemoteOperationMessage,
	type CollaborationSerializedOperation,
	type CollaborationServerMessage,
	type CollaborationServerMessageKind,
	type CollaborationSocketFactory,
	type CollaborationSubmitOperationOptions,
	type CollaborationWebSocketLike,
} from './types.js';
