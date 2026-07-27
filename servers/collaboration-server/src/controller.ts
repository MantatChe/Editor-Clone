// SPDX-License-Identifier: MIT

import {
	COLLABORATION_MESSAGE_TYPE,
	assertCollaborationClientMessage,
	decodeCollaborationMessage,
	encodeCollaborationMessage,
	type CollaborationClientMessage,
	type CollaborationServerMessage,
} from '@editor-clone/collaboration-core';
import pino from 'pino';
import { DocumentSession } from './session.js';
import type {
	CollaborationServerControllerOptions,
	CollaborationServerSocketLike,
	CollaborationSessionConnection,
} from './types.js';
import { CollaborationServerError, toCollaborationServerError } from './errors.js';

const OPEN_READY_STATE = 1;
const SKIP_NON_COLLABORATION_PAYLOAD = Symbol('skipNonCollaborationPayload');

export class CollaborationServerController {
	private readonly _options: CollaborationServerControllerOptions;
	private readonly _sessions = new Map<string, DocumentSession>();
	private readonly _sessionLoads = new Map<string, Promise<DocumentSession>>();
	private readonly _logger;

	constructor(options: CollaborationServerControllerOptions = {}) {
		this._options = options;
		this._logger = options.logger ?? pino({ name: 'editor-clone-collaboration-server', level: 'silent' });
	}

	get documentIds(): readonly string[] {
		return [...this._sessions.keys()].sort();
	}

	async getSession(documentId: string): Promise<DocumentSession> {
		const existing = this._sessions.get(documentId);
		if (existing) return existing;
		const inFlight = this._sessionLoads.get(documentId);
		if (inFlight) return inFlight;
		const load = DocumentSession.create({
			documentId,
			serverId: this._options.serverId,
			persistence: this._options.persistence,
			snapshotEveryOperations: this._options.snapshotEveryOperations,
			snapshotIntervalMs: this._options.snapshotIntervalMs,
			now: this._options.now,
			logger: this._options.logger,
		}).then(session => {
			this._sessions.set(documentId, session);
			this._sessionLoads.delete(documentId);
			return session;
		});
		this._sessionLoads.set(documentId, load);
		return load;
	}

	async acceptSocket(documentId: string, socket: CollaborationServerSocketLike): Promise<void> {
		const session = await this.getSession(documentId);
		let connectionId: string | null = null;
		const send = (message: CollaborationServerMessage): void => {
			if (!isSocketOpen(socket)) return;
			socket.send(encodeCollaborationMessage(message));
		};
		const ensureConnection = (message: CollaborationClientMessage): string => {
			if (connectionId) return connectionId;
			const connection: Omit<CollaborationSessionConnection, 'id'> = {
				clientId: message.clientId,
				sessionId: message.kind === 'hello' ? message.sessionId : undefined,
				send,
			};
			connectionId = session.addConnection(connection);
			return connectionId;
		};
		const onMessage = (eventOrData: unknown): void => {
			try {
				const payload = extractCollaborationPayload(extractMessageData(eventOrData));
				if (payload === SKIP_NON_COLLABORATION_PAYLOAD) return;
				const message = assertCollaborationClientMessage(decodeCollaborationMessage(payload));
				const id = ensureConnection(message);
				const result = session.handleClientMessage(message, id);
				for (const response of result.responses) send(response);
			} catch (error) {
				const serverError = protocolError(error);
				send(session.createErrorMessage(serverError));
				this._logger.warn({ err: error, documentId }, 'Rejected collaboration socket message');
			}
		};
		const onClose = (): void => {
			if (connectionId) session.removeConnection(connectionId);
			connectionId = null;
		};
		const onError = (error: unknown): void => {
			this._logger.warn({ err: error, documentId }, 'Collaboration socket error');
		};
		addSocketListener(socket, 'message', onMessage);
		addSocketListener(socket, 'close', onClose);
		addSocketListener(socket, 'error', onError);
	}

	async flushSnapshots(): Promise<void> {
		await Promise.all([...this._sessions.values()].map(session => session.flushSnapshot()));
	}

	async close(): Promise<void> {
		await this.flushSnapshots();
		for (const session of this._sessions.values()) session.close();
		this._sessions.clear();
	}
}

function protocolError(error: unknown): CollaborationServerError {
	if (error instanceof CollaborationServerError) return error;
	const normalized = toCollaborationServerError(error);
	return new CollaborationServerError('protocol-invalid', normalized.message, {
		retryable: false,
		details: normalized.details,
	});
}

function isSocketOpen(socket: CollaborationServerSocketLike): boolean {
	return socket.readyState === undefined || socket.readyState === OPEN_READY_STATE;
}

function addSocketListener(
	socket: CollaborationServerSocketLike,
	type: 'message' | 'close' | 'error',
	listener: (...args: unknown[]) => void,
): void {
	if (socket.addEventListener) {
		socket.addEventListener(type, event => listener(event));
		return;
	}
	socket.on?.(type, listener);
}

function extractMessageData(event: unknown): unknown {
	if (typeof event === 'object' && event !== null && 'data' in event) {
		return (event as { readonly data: unknown }).data;
	}
	return event;
}

function extractCollaborationPayload(input: unknown): unknown | typeof SKIP_NON_COLLABORATION_PAYLOAD {
	const decoded = decodeSocketData(input);
	if (typeof decoded === 'string') {
		try {
			return filterParsedPayload(JSON.parse(decoded) as unknown);
		} catch {
			return decoded;
		}
	}
	return filterParsedPayload(decoded);
}

function filterParsedPayload(input: unknown): unknown | typeof SKIP_NON_COLLABORATION_PAYLOAD {
	if (typeof input === 'object' && input !== null && 'type' in input) {
		const type = (input as { readonly type: unknown }).type;
		if (type !== COLLABORATION_MESSAGE_TYPE) return SKIP_NON_COLLABORATION_PAYLOAD;
	}
	return input;
}

function decodeSocketData(input: unknown): unknown {
	if (typeof input === 'string') return input;
	if (input instanceof ArrayBuffer) return new TextDecoder().decode(input);
	if (ArrayBuffer.isView(input)) return new TextDecoder().decode(input);
	return input;
}
