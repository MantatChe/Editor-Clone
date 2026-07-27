// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';
import type {
	AwarenessChangeEvent,
	AwarenessState,
	CollaborationAckEvent,
	CollaborationQueuedOperation,
	CollaborationRemoteOperationEvent,
	CollaborationSerializedOperation,
} from '@editor-clone/collaboration-core';
import type { CloudServicesClient, CloudServicesClientOptions } from '@editor-clone/cloud-services-client';
import type { RemoteCursorRenderer } from './remotecursorrenderer.js';

export interface RealTimeCollaborationSessionOptions {
	readonly document: model.Document;
	readonly client: CloudServicesClient;
	readonly cursorRenderer?: RemoteCursorRenderer;
	readonly now?: () => number;
	readonly latencyBudgetMs?: number;
	readonly submitLocalOperations?: boolean;
	readonly destroyClientOnDestroy?: boolean;
}

export type RealTimeCloudServicesOptions = Omit<CloudServicesClientOptions, 'collaboration'> & {
	readonly document: model.Document;
	readonly collaboration?: Omit<NonNullable<CloudServicesClientOptions['collaboration']>, 'document'>;
	readonly cursorRenderer?: RemoteCursorRenderer;
	readonly now?: () => number;
	readonly latencyBudgetMs?: number;
	readonly submitLocalOperations?: boolean;
};

export interface RealTimeLocalOperationEvent {
	readonly requestId: string;
	readonly operation: CollaborationSerializedOperation;
	readonly submittedAt: number;
}

export interface RealTimeRemoteOperationEvent {
	readonly accepted: CollaborationRemoteOperationEvent['accepted'];
	readonly appliedOperations: readonly CollaborationSerializedOperation[];
	readonly receivedAt: number;
	readonly appliedAt: number;
	readonly latencyMs: number;
}

export interface RealTimeAckEvent {
	readonly ack: CollaborationAckEvent;
	readonly pending: readonly CollaborationQueuedOperation[];
}

export interface RealTimePendingEvent {
	readonly pending: readonly CollaborationQueuedOperation[];
}

export interface RealTimeAwarenessEvent {
	readonly change: AwarenessChangeEvent;
	readonly states: readonly AwarenessState[];
}

export interface RealtimeLatencyStats {
	readonly count: number;
	readonly latestMs: number | null;
	readonly p95Ms: number | null;
	readonly budgetMs: number;
	readonly withinBudget: boolean;
}

export interface RemoteCursorRect {
	readonly left: number;
	readonly top: number;
	readonly height?: number;
	readonly width?: number;
}

export type RemoteCursorRectResolver = (state: AwarenessState) => RemoteCursorRect | DOMRect | null;

export interface RemoteCursorRendererOptions {
	readonly container: HTMLElement;
	readonly resolveCursorRect: RemoteCursorRectResolver;
	readonly className?: string;
	readonly labelClassName?: string;
	readonly selectionClassName?: string;
	readonly markerAttribute?: string;
}
