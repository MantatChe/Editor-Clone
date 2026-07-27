// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	AWARENESS_MESSAGE_TYPE,
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	encodeCollaborationMessage,
	type CollaborationAcceptedOperation,
	type CollaborationCatchUpMessage,
	type CollaborationClientMessage,
	type CollaborationServerMessage,
} from '@editor-clone/collaboration-core';
import { CloudServicesClient, type CloudServicesNativeSocketLike } from '@editor-clone/cloud-services-client';
import { RealTimeCollaborationSession, RemoteCursorRenderer } from '../src/index.js';

class FakeNativeSocket implements CloudServicesNativeSocketLike {
	readonly sent: string[] = [];
	readyState = 0;
	private readonly _listeners = new Map<string, Set<(event: unknown) => void>>();

	constructor(
		readonly clientId: string,
		private readonly _hub: LocalCollaborationHub,
	) {}

	send(data: string): void {
		this.sent.push(data);
		this._hub.receive(this, data);
	}

	close(): void {
		this.readyState = 3;
		this.emit('close');
	}

	addEventListener(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void {
		let listeners = this._listeners.get(type);
		if (!listeners) {
			listeners = new Set();
			this._listeners.set(type, listeners);
		}
		listeners.add(listener);
	}

	removeEventListener(type: 'message' | 'open' | 'close' | 'error', listener: (event: unknown) => void): void {
		this._listeners.get(type)?.delete(listener);
	}

	emit(type: 'message' | 'open' | 'close' | 'error', event: unknown = {}): void {
		if (type === 'open') this.readyState = 1;
		if (type === 'close') this.readyState = 3;
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}
}

class LocalCollaborationHub {
	readonly sockets: FakeNativeSocket[] = [];
	private _serverVersion = 0;
	private readonly _history: CollaborationAcceptedOperation[] = [];

	createSocket(clientId: string): FakeNativeSocket {
		const socket = new FakeNativeSocket(clientId, this);
		this.sockets.push(socket);
		return socket;
	}

	openAll(): void {
		for (const socket of this.sockets) socket.emit('open');
	}

	receive(sender: FakeNativeSocket, data: string): void {
		const message = JSON.parse(data) as CollaborationClientMessage | { readonly type: string };
		if (message.type === AWARENESS_MESSAGE_TYPE) {
			this.broadcast(sender, data);
			return;
		}
		if (message.type !== COLLABORATION_MESSAGE_TYPE) return;
		const collaborationMessage = message as CollaborationClientMessage;
		switch (collaborationMessage.kind) {
			case 'hello':
				this.deliver(sender, {
					type: COLLABORATION_MESSAGE_TYPE,
					schemaVersion: COLLABORATION_PROTOCOL_VERSION,
					kind: 'ready',
					documentId: collaborationMessage.documentId,
					clientId: 'server',
					sentAt: 0,
					serverVersion: this._serverVersion,
					sessionId: collaborationMessage.sessionId,
				});
				this.deliver(
					sender,
					this.catchup(collaborationMessage.documentId, collaborationMessage.lastKnownVersion),
				);
				return;
			case 'catchup':
				this.deliver(sender, this.catchup(collaborationMessage.documentId, collaborationMessage.sinceVersion));
				return;
			case 'operation': {
				this._serverVersion += 1;
				const accepted: CollaborationAcceptedOperation = {
					requestId: collaborationMessage.requestId,
					parentRequestId: collaborationMessage.parentRequestId,
					clientId: collaborationMessage.clientId,
					baseVersion: collaborationMessage.baseVersion,
					operation: collaborationMessage.operation,
					serverVersion: this._serverVersion,
				};
				this._history.push(accepted);
				this.deliver(sender, {
					type: COLLABORATION_MESSAGE_TYPE,
					schemaVersion: COLLABORATION_PROTOCOL_VERSION,
					kind: 'ack',
					documentId: collaborationMessage.documentId,
					clientId: collaborationMessage.clientId,
					sentAt: 0,
					requestId: collaborationMessage.requestId,
					parentRequestId: collaborationMessage.parentRequestId,
					baseVersion: collaborationMessage.baseVersion,
					serverVersion: this._serverVersion,
					operation: collaborationMessage.operation,
				});
				this.broadcast(sender, {
					type: COLLABORATION_MESSAGE_TYPE,
					schemaVersion: COLLABORATION_PROTOCOL_VERSION,
					kind: 'operation',
					documentId: collaborationMessage.documentId,
					clientId: collaborationMessage.clientId,
					sentAt: 0,
					requestId: collaborationMessage.requestId,
					parentRequestId: collaborationMessage.parentRequestId,
					baseVersion: collaborationMessage.baseVersion,
					serverVersion: this._serverVersion,
					operation: collaborationMessage.operation,
				});
			}
		}
	}

	private catchup(documentId: string, sinceVersion: number): CollaborationCatchUpMessage {
		return {
			type: COLLABORATION_MESSAGE_TYPE,
			schemaVersion: COLLABORATION_PROTOCOL_VERSION,
			kind: 'catchup',
			documentId,
			clientId: 'server',
			sentAt: 0,
			baseVersion: sinceVersion,
			serverVersion: this._serverVersion,
			operations: this._history.filter(operation => operation.serverVersion > sinceVersion),
		};
	}

	private broadcast(sender: FakeNativeSocket, data: string | CollaborationServerMessage): void {
		const payload = typeof data === 'string' ? data : encodeCollaborationMessage(data);
		for (const socket of this.sockets) {
			if (socket !== sender) socket.emit('message', { data: payload });
		}
	}

	private deliver(receiver: FakeNativeSocket, data: CollaborationServerMessage): void {
		receiver.emit('message', { data: encodeCollaborationMessage(data) });
	}
}

function createDocument(): { document: model.Document; root: model.RootElement } {
	const document = new model.Document();
	const root = document.createRoot();
	return { document, root };
}

function createSession(input: {
	clientId: string;
	document: model.Document;
	hub: LocalCollaborationHub;
	now: () => number;
	cursorRenderer?: RemoteCursorRenderer;
}): RealTimeCollaborationSession {
	let request = 0;
	const client = new CloudServicesClient({
		documentId: 'doc-1',
		endpoint: 'wss://example.test/collaboration/doc-1',
		clientId: input.clientId,
		user: { id: input.clientId, name: input.clientId === 'alice' ? 'Alice' : 'Bob', color: '#db4437' },
		tokenProvider: () => ({ value: `jwt-${input.clientId}` }),
		socketFactory: () => input.hub.createSocket(input.clientId),
		now: input.now,
		collaboration: {
			document: input.document,
			sessionId: `session-${input.clientId}`,
			idFactory: () => `${input.clientId}-request-${++request}`,
		},
	});
	return new RealTimeCollaborationSession({
		document: input.document,
		client,
		cursorRenderer: input.cursorRenderer,
		now: input.now,
	});
}

function textContent(root: model.RootElement): string {
	return [...root.getChildren()].map(node => (node instanceof model.Text ? node.data : '')).join('');
}

describe('RealTimeCollaborationSession', () => {
	it('syncs two browser documents through one localhost-style shared WebSocket path under the 100ms p95 budget', async () => {
		let clock = 1_000;
		const hub = new LocalCollaborationHub();
		const a = createDocument();
		const b = createDocument();
		const alice = createSession({ clientId: 'alice', document: a.document, hub, now: () => clock });
		const bob = createSession({ clientId: 'bob', document: b.document, hub, now: () => clock });
		const remoteEvents: unknown[] = [];
		bob.on('remoteOperation', (_info, event) => remoteEvents.push(event));

		await alice.connect();
		await bob.connect();
		hub.openAll();

		clock += 8;
		a.document.change(writer => {
			writer.insertText('Hi', a.root);
		});

		expect(textContent(a.root)).toBe('Hi');
		expect(textContent(b.root)).toBe('Hi');
		expect(remoteEvents).toHaveLength(1);
		expect(bob.getLatencyStats()).toMatchObject({ count: 1, p95Ms: 0, withinBudget: true, budgetMs: 100 });
		expect(hub.sockets[0]!.sent.filter(item => JSON.parse(item).type === COLLABORATION_MESSAGE_TYPE)).toHaveLength(
			3,
		);
		expect(hub.sockets[1]!.sent.filter(item => JSON.parse(item).kind === 'operation')).toHaveLength(0);
	});

	it('publishes selection awareness and renders remote cursor labels with user name and color', async () => {
		const hub = new LocalCollaborationHub();
		const a = createDocument();
		const b = createDocument();
		const overlay = document.createElement('div');
		document.body.append(overlay);
		const renderer = new RemoteCursorRenderer({
			container: overlay,
			resolveCursorRect: state => ({ left: state.cursor?.path[0] ?? 0, top: 7, height: 18 }),
		});
		const alice = createSession({ clientId: 'alice', document: a.document, hub, now: () => 2_000 });
		const bob = createSession({
			clientId: 'bob',
			document: b.document,
			hub,
			now: () => 2_000,
			cursorRenderer: renderer,
		});

		await alice.connect();
		await bob.connect();
		hub.openAll();

		a.document.selection.setTo(model.Position.fromParentAndOffset(a.root, 0));

		const marker = overlay.querySelector<HTMLElement>('[data-editor-remote-client-id="alice"]');
		expect(marker).not.toBeNull();
		expect(marker?.dataset.userName).toBe('Alice');
		expect(marker?.style.borderColor).toBe('#db4437');
		expect(marker?.querySelector('.editor-remote-cursor__label')?.textContent).toBe('Alice');
	});
});
