// SPDX-License-Identifier: MIT

export { AwarenessProtocol } from './protocol.js';
export {
	AwarenessWebSocketBridge,
	bindAwarenessToWebSocket,
	type AwarenessWebSocketBridgeOptions,
	type AwarenessWebSocketLike,
} from './websocket.js';
export { AwarenessProtocolError } from './errors.js';
export {
	assertAwarenessMessage,
	assertAwarenessWireState,
	decodeAwarenessMessage,
	encodeAwarenessMessage,
} from './validation.js';
export {
	AWARENESS_MESSAGE_TYPE,
	AWARENESS_PROTOCOL_VERSION,
	type AwarenessApplyResult,
	type AwarenessChangeEvent,
	type AwarenessJsonObject,
	type AwarenessJsonValue,
	type AwarenessLocalUpdate,
	type AwarenessMessage,
	type AwarenessMessageBase,
	type AwarenessMessageKind,
	type AwarenessOutgoingEvent,
	type AwarenessPosition,
	type AwarenessPresenceStatus,
	type AwarenessProtocolOptions,
	type AwarenessRange,
	type AwarenessRemoveMessage,
	type AwarenessSelection,
	type AwarenessState,
	type AwarenessSyncMessage,
	type AwarenessUpdateMessage,
	type AwarenessUser,
	type AwarenessWireState,
} from './types.js';
