// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';

export const AWARENESS_PROTOCOL_VERSION = 1;
export const AWARENESS_MESSAGE_TYPE = 'editor-clone:awareness';

export type AwarenessMessageKind = 'sync' | 'update' | 'remove';
export type AwarenessPresenceStatus = 'online' | 'away' | 'busy';
export type AwarenessJsonValue =
	| null
	| boolean
	| number
	| string
	| AwarenessJsonValue[]
	| { [key: string]: AwarenessJsonValue };
export type AwarenessJsonObject = { readonly [key: string]: AwarenessJsonValue };
export type AwarenessPosition = model.operation.SerializedPosition;
export type AwarenessRange = model.operation.SerializedRange;

export interface AwarenessUser {
	readonly id: string;
	readonly name?: string;
	readonly color?: string;
	readonly avatarUrl?: string;
	readonly metadata?: AwarenessJsonObject;
}

export interface AwarenessSelection {
	readonly ranges: readonly AwarenessRange[];
	readonly isBackward: boolean;
}

export interface AwarenessWireState {
	readonly clientId: string;
	readonly user: AwarenessUser;
	readonly status: AwarenessPresenceStatus;
	readonly cursor: AwarenessPosition | null;
	readonly selection: AwarenessSelection | null;
	readonly metadata?: AwarenessJsonObject;
	readonly updatedAt: number;
}

export interface AwarenessState extends AwarenessWireState {
	readonly lastSeenAt: number;
}

export interface AwarenessMessageBase {
	readonly type: typeof AWARENESS_MESSAGE_TYPE;
	readonly schemaVersion: typeof AWARENESS_PROTOCOL_VERSION;
	readonly kind: AwarenessMessageKind;
	readonly senderId: string;
	readonly sentAt: number;
}

export interface AwarenessUpdateMessage extends AwarenessMessageBase {
	readonly kind: 'update';
	readonly state: AwarenessWireState;
}

export interface AwarenessSyncMessage extends AwarenessMessageBase {
	readonly kind: 'sync';
	readonly states: readonly AwarenessWireState[];
}

export interface AwarenessRemoveMessage extends AwarenessMessageBase {
	readonly kind: 'remove';
	readonly removedClientIds: readonly string[];
}

export type AwarenessMessage = AwarenessUpdateMessage | AwarenessSyncMessage | AwarenessRemoveMessage;

export interface AwarenessLocalUpdate {
	readonly user?: Partial<AwarenessUser>;
	readonly status?: AwarenessPresenceStatus;
	readonly cursor?: AwarenessPosition | null;
	readonly selection?: AwarenessSelection | null;
	readonly metadata?: AwarenessJsonObject | null;
}

export interface AwarenessProtocolOptions {
	readonly clientId: string;
	readonly user: AwarenessUser;
	readonly now?: () => number;
	readonly staleTimeoutMs?: number;
	readonly metadata?: AwarenessJsonObject;
}

export interface AwarenessApplyResult {
	readonly changed: boolean;
	readonly added: readonly string[];
	readonly updated: readonly string[];
	readonly removed: readonly string[];
}

export interface AwarenessChangeEvent extends AwarenessApplyResult {
	readonly states: readonly AwarenessState[];
}

export interface AwarenessOutgoingEvent {
	readonly message: AwarenessMessage;
}
