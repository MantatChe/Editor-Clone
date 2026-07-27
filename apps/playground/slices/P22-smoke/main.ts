// SPDX-License-Identifier: MIT

import {
	AWARENESS_MESSAGE_TYPE,
	AwarenessProtocol,
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	CollaborationClient,
	bindAwarenessToWebSocket,
	decodeAwarenessMessage,
	encodeCollaborationMessage,
	extractAsyncCollaborationData,
	mergeAsyncCollaborationData,
	saveAsyncCollaborationData,
	stripAsyncCollaborationEnvelopes,
	type AwarenessMessage,
	type AsyncCollaborationState,
	type CollaborationAcceptedOperation,
	type CollaborationCatchUpMessage,
	type CollaborationClientMessage,
	type CollaborationMessage,
	type CollaborationQueuedOperation,
	type CollaborationSerializedOperation,
	type CollaborationServerMessage,
} from '@editor-clone/collaboration-core';
import {
	CloudServicesClient,
	JwtTokenManager,
	createAuthenticatedProtocols,
	createAuthenticatedWebSocketUrl,
	type CloudServicesNativeSocketLike,
} from '@editor-clone/cloud-services-client';
import { model } from '@editor-clone/engine';
import { RealTimeCollaborationSession, RemoteCursorRenderer } from '@editor-clone/real-time-collaboration';
import {
	COMMENT_THREAD_DATA_ATTR,
	commentMarkerName,
	extractSerializedCommentThreads,
	parseSerializedCommentThread,
	serializeCommentThread,
} from '@editor-clone/comments';
import {
	SUGGESTION_DATA_ATTR,
	extractSerializedSuggestions,
	parseSerializedSuggestion,
	serializeSuggestion,
	suggestionMarkerName,
} from '@editor-clone/track-changes';
import { createRevision, diffRevisions } from '@editor-clone/revision-history';
import { filterStaticMentionItems, matchMentionQuery, mentionLabel, mentionThreadId } from '@editor-clone/mention';
import { InMemoryAssetManagerClient, createResponsiveSrcset, normalizeAssetRecord } from '@editor-clone/asset-manager';
import { Base64ImageUploadAdapter } from '@editor-clone/upload-adapter-base64';
import { normalizeSimpleUploadResponse } from '@editor-clone/upload-adapter-simple';
import {
	createUploadcareLikeImageResult,
	normalizeUploadcareLikeAsset,
} from '@editor-clone/upload-adapter-uploadcare-like';
import {
	HttpPdfExportClient,
	PDF_EXPORT_MIME_TYPE,
	filenameFromDisposition as pdfFilenameFromDisposition,
	normalizeFilename as normalizePdfFilename,
} from '@editor-clone/export-pdf';
import {
	HttpWordExportClient,
	WORD_EXPORT_MIME_TYPE,
	filenameFromDisposition as wordFilenameFromDisposition,
	inlineStyles,
	normalizeFilename as normalizeWordFilename,
	parseCssRules,
	parseStyleAttribute,
} from '@editor-clone/export-word';
import { HTML_IMPORT_MIME_TYPE, HttpWordImportClient, bytesToBase64 } from '@editor-clone/import-word';
import {
	AiProviderRegistry,
	HttpStreamingAiProvider,
	TokenBucketRateLimiter,
	createRateLimitHook,
	extractJsonText,
	normalizePromptMessages,
	promptToText,
	readJsonLinesText,
	readPlainText,
	readSseJsonText,
	staticTokenProvider,
	type TextChunk,
} from '@editor-clone/ai-core';
import { diffText } from '@editor-clone/ai-quick-actions';
import { buildAiReviewPrompt, parseAiReviewResponse } from '@editor-clone/ai-review';
import {
	buildAiTranslatePrompt,
	parseAiTranslateResponse,
	preserveTranslationWhitespace,
} from '@editor-clone/ai-translate';
import {
	buildAiChatPrompt,
	cloneMessagesForPrompt,
	renderAiChatShortcutPrompt,
	responseTextToSafeHtml,
} from '@editor-clone/ai-chat';
import { BoldEditing } from '@editor-clone/basic-styles';
import { HeadlessEditor } from '@editor-clone/headless-editor';
import {
	JSON_DOCUMENT_FORMAT,
	assertJsonDocument,
	editorToJson,
	loadEditorFromJson,
	parseJsonDocument,
	renderJsonToStaticHtml,
	stringifyJsonDocument,
} from '@editor-clone/json-data';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { renderStaticHtml, staticElement, staticHtml, staticText } from '@editor-clone/static-renderer';

export interface PhaseSmokeResult {
	readonly ok: true;
	readonly phase: string;
	readonly flow: string;
	readonly summary: Record<string, unknown>;
}

type SmokeFlow = () => Promise<Record<string, unknown>> | Record<string, unknown>;

type SmokeWindow = Window & {
	__editorPhaseSmoke?: {
		run(phase: string, flow: string): Promise<PhaseSmokeResult>;
		list(): Record<string, readonly string[]>;
	};
};

const TEST_PLUGINS = [ParagraphEditing, BoldEditing] as const;

function invariant(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

function expectEqual<T>(actual: T, expected: T, message: string): void {
	const actualJson = JSON.stringify(actual);
	const expectedJson = JSON.stringify(expected);
	if (actualJson !== expectedJson) {
		throw new Error(`${message}: expected ${expectedJson}, got ${actualJson}`);
	}
}

function noop(baseVersion: number): CollaborationSerializedOperation {
	return { __type: 'noop', schemaVersion: 1, baseVersion };
}

class EventSocket {
	readonly sent: string[] = [];
	readyState = 1;
	private readonly _listeners = new Map<string, Set<(event: unknown) => void>>();

	send(data: string): void {
		this.sent.push(data);
	}

	close(_code?: number, _reason?: string): void {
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

function collaborationAck(requestId: string, serverVersion: number, operation = noop(0)): CollaborationMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'ack',
		documentId: 'doc-1',
		clientId: 'alice',
		sentAt: 2_000,
		requestId,
		baseVersion: operation.baseVersion,
		serverVersion,
		operation,
	};
}

function asyncState(seed: 'alice' | 'bob'): AsyncCollaborationState {
	const isAlice = seed === 'alice';
	return {
		documentId: 'doc-1',
		clientId: seed,
		baseVersion: isAlice ? 3 : 5,
		savedAt: isAlice ? '2026-06-17T10:00:00.000Z' : '2026-06-17T11:00:00.000Z',
		comments: [
			{
				id: 'thread-1',
				comments: [
					{
						id: isAlice ? 'c1' : 'c2',
						body: isAlice ? ' Please review ' : 'Looks good',
						author: { id: seed, name: seed },
						createdAt: isAlice ? '2026-06-17T09:00:00.000Z' : '2026-06-17T10:00:00.000Z',
					},
				],
				resolved: !isAlice,
				createdAt: '2026-06-17T09:00:00.000Z',
				updatedAt: isAlice ? '2026-06-17T09:00:00.000Z' : '2026-06-17T10:00:00.000Z',
			},
		],
		suggestions: [
			{
				id: 'suggestion-1',
				type: 'insertion',
				status: isAlice ? 'pending' : 'accepted',
				proposedText: 'hello',
				createdAt: '2026-06-17T09:00:00.000Z',
				updatedAt: isAlice ? '2026-06-17T09:00:00.000Z' : '2026-06-17T10:30:00.000Z',
			},
		],
		revisions: [
			{
				id: 'revision-1',
				name: isAlice ? 'Before review' : 'Conflicting offline save',
				data: isAlice ? '<p>A</p>' : '<p>B</p>',
				createdAt: isAlice ? '2026-06-17T09:00:00.000Z' : '2026-06-17T10:00:00.000Z',
				updatedAt: isAlice ? '2026-06-17T09:00:00.000Z' : '2026-06-17T10:00:00.000Z',
			},
		],
	};
}

function createDocument(): { document: model.Document; root: model.RootElement } {
	const document = new model.Document();
	const root = document.createRoot();
	return { document, root };
}

function textContent(root: model.RootElement): string {
	return [...root.getChildren()].map(node => (node instanceof model.Text ? node.data : '')).join('');
}

class RealtimeSocket implements CloudServicesNativeSocketLike {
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
	readonly sockets: RealtimeSocket[] = [];
	private _serverVersion = 0;
	private readonly _history: CollaborationAcceptedOperation[] = [];

	createSocket(clientId: string): RealtimeSocket {
		const socket = new RealtimeSocket(clientId, this);
		this.sockets.push(socket);
		return socket;
	}

	openAll(): void {
		for (const socket of this.sockets) socket.emit('open');
	}

	receive(sender: RealtimeSocket, data: string): void {
		const parsed = JSON.parse(data) as CollaborationClientMessage | { readonly type: string };
		if (parsed.type === AWARENESS_MESSAGE_TYPE) {
			this.broadcast(sender, data);
			return;
		}
		if (parsed.type !== COLLABORATION_MESSAGE_TYPE) return;
		const message = parsed as CollaborationClientMessage;
		switch (message.kind) {
			case 'hello':
				this.deliver(sender, {
					type: COLLABORATION_MESSAGE_TYPE,
					schemaVersion: COLLABORATION_PROTOCOL_VERSION,
					kind: 'ready',
					documentId: message.documentId,
					clientId: 'server',
					sentAt: 0,
					serverVersion: this._serverVersion,
					sessionId: message.sessionId,
				});
				this.deliver(sender, this.catchup(message.documentId, message.lastKnownVersion));
				return;
			case 'catchup':
				this.deliver(sender, this.catchup(message.documentId, message.sinceVersion));
				return;
			case 'operation': {
				this._serverVersion += 1;
				const accepted: CollaborationAcceptedOperation = {
					requestId: message.requestId,
					parentRequestId: message.parentRequestId,
					clientId: message.clientId,
					baseVersion: message.baseVersion,
					operation: message.operation,
					serverVersion: this._serverVersion,
				};
				this._history.push(accepted);
				this.deliver(sender, {
					type: COLLABORATION_MESSAGE_TYPE,
					schemaVersion: COLLABORATION_PROTOCOL_VERSION,
					kind: 'ack',
					documentId: message.documentId,
					clientId: message.clientId,
					sentAt: 0,
					requestId: message.requestId,
					parentRequestId: message.parentRequestId,
					baseVersion: message.baseVersion,
					serverVersion: this._serverVersion,
					operation: message.operation,
				});
				this.broadcast(sender, {
					type: COLLABORATION_MESSAGE_TYPE,
					schemaVersion: COLLABORATION_PROTOCOL_VERSION,
					kind: 'operation',
					documentId: message.documentId,
					clientId: message.clientId,
					sentAt: 0,
					requestId: message.requestId,
					parentRequestId: message.parentRequestId,
					baseVersion: message.baseVersion,
					serverVersion: this._serverVersion,
					operation: message.operation,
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

	private broadcast(sender: RealtimeSocket, data: string | CollaborationServerMessage): void {
		const payload = typeof data === 'string' ? data : encodeCollaborationMessage(data);
		for (const socket of this.sockets) {
			if (socket !== sender) socket.emit('message', { data: payload });
		}
	}

	private deliver(receiver: RealtimeSocket, data: CollaborationServerMessage): void {
		receiver.emit('message', { data: encodeCollaborationMessage(data) });
	}
}

function createRealtimeSession(input: {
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

async function collect(iterable: AsyncIterable<TextChunk>): Promise<string> {
	let text = '';
	for await (const chunk of iterable) text += chunk.text;
	return text;
}

function textResponse(body: string, contentType = 'text/plain'): Response {
	return new Response(
		new ReadableStream({
			start(controller) {
				controller.enqueue(new TextEncoder().encode(body));
				controller.close();
			},
		}),
		{ headers: { 'content-type': contentType } },
	);
}

async function withMockFetch<T>(fetcher: typeof fetch, callback: () => Promise<T>): Promise<T> {
	const original = globalThis.fetch;
	Object.defineProperty(globalThis, 'fetch', { configurable: true, value: fetcher });
	try {
		return await callback();
	} finally {
		Object.defineProperty(globalThis, 'fetch', { configurable: true, value: original });
	}
}

const p13Flows: Record<string, SmokeFlow> = {
	'awareness-update-roundtrip': () => {
		let now = 1_000;
		const alice = new AwarenessProtocol({
			clientId: 'alice',
			user: { id: 'alice', name: 'Alice', metadata: { role: 'author' } },
			now: () => now,
		});
		const bob = new AwarenessProtocol({ clientId: 'bob', user: { id: 'bob', name: 'Bob' }, now: () => now });
		now += 5;
		const message = alice.updateLocal(
			{
				cursor: { rootName: 'main', path: [0, 1] },
				selection: {
					ranges: [
						{
							start: { rootName: 'main', path: [0, 1] },
							end: { rootName: 'main', path: [0, 3] },
						},
					],
					isBackward: false,
				},
				metadata: { panel: 'main' },
			},
			{ broadcast: false },
		);
		const result = bob.receiveMessage(message);
		const remote = bob.getRemoteState('alice');
		invariant(remote?.selection?.ranges[0]?.end.path[1] === 3, 'remote awareness selection not applied');
		invariant(remote?.user.metadata?.role === 'author', 'remote user metadata missing');
		return { changed: result.changed, status: remote.status, cursorPath: remote.cursor?.path.join('.') };
	},
	'awareness-websocket-bridge-removal': () => {
		const protocol = new AwarenessProtocol({ clientId: 'bob', user: { id: 'bob', name: 'Bob' }, now: () => 2_000 });
		const socket = new EventSocket();
		const bridge = bindAwarenessToWebSocket(protocol, socket);
		const first = decodeAwarenessMessage(socket.sent[0]!) as AwarenessMessage;
		protocol.updateLocal({ status: 'busy' });
		const update = decodeAwarenessMessage(socket.sent.at(-1)!) as AwarenessMessage;
		bridge.destroy();
		const remove = decodeAwarenessMessage(socket.sent.at(-1)!) as AwarenessMessage;
		invariant(first.kind === 'sync', 'bridge did not announce sync');
		invariant(update.kind === 'update', 'bridge did not send update');
		invariant(remove.kind === 'remove', 'bridge did not send remove');
		return { sentKinds: socket.sent.map(item => (decodeAwarenessMessage(item) as AwarenessMessage).kind) };
	},
	'collaboration-queue-ack-transform': () => {
		const socket = new EventSocket();
		socket.readyState = 0;
		const transforms: Array<{ pending: string; accepted: string }> = [];
		const client = new CollaborationClient({
			documentId: 'doc-1',
			clientId: 'alice',
			sessionId: 'session-1',
			socket,
			now: () => 1_000,
			idFactory: () => 'generated-id',
			transformOperations: (pending: CollaborationQueuedOperation, accepted: CollaborationAcceptedOperation) => {
				transforms.push({ pending: pending.requestId, accepted: accepted.requestId });
				return [{ ...pending.operation, baseVersion: accepted.serverVersion }];
			},
		});
		client.connect();
		socket.emit('open');
		client.submitOperation(noop(0), { requestId: 'op-1' });
		client.submitOperation(noop(0), { requestId: 'op-2' });
		client.receiveMessage(collaborationAck('op-1', 7));
		invariant(client.pending.length === 1, 'ack did not reduce pending queue');
		invariant(client.pending[0]?.operation.baseVersion === 7, 'pending operation was not transformed');
		return { baseVersion: client.baseVersion, pending: client.pending.map(item => item.requestId), transforms };
	},
	'async-collaboration-envelope-merge': () => {
		const primary = saveAsyncCollaborationData('<p>Primary</p>', asyncState('alice'));
		const incoming = saveAsyncCollaborationData('<p>Incoming</p>', asyncState('bob'));
		const merged = mergeAsyncCollaborationData(primary, incoming);
		const extracted = extractAsyncCollaborationData(merged.data);
		invariant(merged.primaryData === '<p>Primary</p>', 'primary body not preserved');
		invariant(merged.state.comments[0]?.comments.length === 2, 'comments not merged');
		invariant(
			stripAsyncCollaborationEnvelopes(merged.data) === '<p>Primary</p>',
			'transport envelope not strippable',
		);
		return {
			baseVersion: merged.state.baseVersion,
			conflicts: merged.conflicts.map(conflict => conflict.kind),
			extractedStates: extracted.states.length,
		};
	},
	'cloud-services-token-refresh': async () => {
		let now = 1_000;
		let sequence = 0;
		const manager = new JwtTokenManager({
			provider: request => ({ value: `token-${++sequence}-${request.reason}`, expiresAt: now + 10_000 }),
			refreshMarginMs: 1_000,
			now: () => now,
		});
		const first = await manager.getToken('connect');
		now = 9_500;
		const cached = await manager.getToken('reconnect');
		now = 10_100;
		const refreshed = await manager.getToken('reconnect');
		const url = createAuthenticatedWebSocketUrl('wss://example.test/collab?room=a', {
			documentId: 'doc-1',
			token: { value: 'jwt.abc' },
		});
		const protocols = createAuthenticatedProtocols(
			{ value: 'jwt.abc' },
			{ placement: 'protocol', protocols: ['editor-clone'], protocolPrefix: 'auth.' },
		);
		invariant(first.value === cached.value, 'usable token was not cached');
		invariant(refreshed.value !== first.value, 'expired token was not refreshed');
		invariant(url.endsWith('token=jwt.abc'), 'query token URL not produced');
		expectEqual(protocols, ['editor-clone', 'auth.jwt.abc'], 'protocol auth mismatch');
		return { tokensIssued: sequence, url, protocols };
	},
};

const p14Flows: Record<string, SmokeFlow> = {
	'realtime-two-document-sync': async () => {
		let clock = 1_000;
		const hub = new LocalCollaborationHub();
		const a = createDocument();
		const b = createDocument();
		const alice = createRealtimeSession({ clientId: 'alice', document: a.document, hub, now: () => clock });
		const bob = createRealtimeSession({ clientId: 'bob', document: b.document, hub, now: () => clock });
		const remoteEvents: unknown[] = [];
		bob.on('remoteOperation', (_info, event) => remoteEvents.push(event));
		await alice.connect();
		await bob.connect();
		hub.openAll();
		clock += 8;
		a.document.change(writer => writer.insertText('Hi', a.root));
		invariant(textContent(a.root) === 'Hi', 'alice document did not update');
		invariant(textContent(b.root) === 'Hi', 'bob document did not receive remote operation');
		const stats = bob.getLatencyStats();
		invariant(stats.withinBudget, 'latency budget exceeded');
		alice.destroy();
		bob.destroy();
		return { remoteEvents: remoteEvents.length, latency: stats };
	},
	'remote-cursor-renderer-dom': () => {
		const overlay = document.createElement('div');
		document.body.append(overlay);
		const renderer = new RemoteCursorRenderer({
			container: overlay,
			resolveCursorRect: state => ({ left: state.cursor?.path[0] ?? 0, top: 7, height: 18 }),
		});
		renderer.render([
			{
				clientId: 'alice',
				user: { id: 'alice', name: 'Alice', color: '#db4437' },
				status: 'online',
				updatedAt: 1,
				cursor: { rootName: 'main', path: [12] },
			},
		]);
		const marker = overlay.querySelector<HTMLElement>('[data-editor-remote-client-id="alice"]');
		invariant(marker?.dataset.userName === 'Alice', 'remote cursor label missing user name');
		invariant(
			marker.style.borderColor === 'rgb(219, 68, 55)' || marker.style.borderColor === '#db4437',
			'cursor color missing',
		);
		renderer.clear();
		invariant(overlay.querySelector('[data-editor-remote-client-id]') === null, 'remote cursor did not clear');
		overlay.remove();
		return { markerRendered: true, cleared: true };
	},
	'comments-thread-serialization': () => {
		const thread = {
			id: 'Thread-1',
			comments: [
				{
					id: 'c1',
					body: 'Please check',
					author: { id: 'alice', name: 'Alice' },
					createdAt: '2026-06-17T00:00:00.000Z',
				},
			],
			resolved: true,
			createdAt: '2026-06-17T00:00:00.000Z',
			updatedAt: '2026-06-17T00:00:00.000Z',
		};
		const serialized = serializeCommentThread(thread);
		const parsed = parseSerializedCommentThread(serialized);
		const html = `<p>A</p><comment-start thread-id="${thread.id}" ${COMMENT_THREAD_DATA_ATTR}="${serialized}"></comment-start>A<comment-end thread-id="${thread.id}"></comment-end>`;
		const extracted = extractSerializedCommentThreads(html);
		invariant(parsed?.id === 'Thread-1', 'comment id normalization unexpected');
		invariant(commentMarkerName(thread.id).startsWith('comment:'), 'comment marker name missing prefix');
		invariant(extracted.length === 1, 'serialized comment thread not extracted');
		return { threadId: thread.id, comments: parsed.comments.length, extracted: extracted.length };
	},
	'track-changes-suggestion-serialization': () => {
		const suggestion = {
			id: 'Replace-1',
			type: 'insertion' as const,
			status: 'pending' as const,
			author: { id: 'bob', name: 'Bob' },
			createdAt: '2026-06-18T00:00:00.000Z',
			updatedAt: '2026-06-18T00:00:00.000Z',
			proposedText: 'hello',
			conflictsWith: ['other', 'other'],
		};
		const encoded = serializeSuggestion(suggestion);
		const parsed = parseSerializedSuggestion(encoded);
		const html = `<suggestion-start suggestion-id="${suggestion.id}" suggestion-type="${suggestion.type}" ${SUGGESTION_DATA_ATTR}="${encoded}"></suggestion-start>x<suggestion-end suggestion-id="${suggestion.id}"></suggestion-end>`;
		const extracted = extractSerializedSuggestions(html);
		invariant(parsed?.proposedText === 'hello', 'suggestion payload did not parse');
		invariant(parsed.conflictsWith.length === 1, 'suggestion conflicts not deduplicated');
		invariant(
			suggestionMarkerName(suggestion.id).startsWith('suggestion:'),
			'suggestion marker name missing prefix',
		);
		return { suggestionId: suggestion.id, conflicts: parsed.conflictsWith, extracted: extracted.length };
	},
	'revision-and-mention-utilities': () => {
		const from = createRevision({ id: 'before', name: '<Before>', data: '<p>Hello world</p>' }, undefined);
		const to = createRevision({ id: 'after', name: 'After', data: '<p>Hello brave editor</p>' }, undefined);
		const diff = diffRevisions(from, to);
		const mention = matchMentionQuery('Hello @al', ['@', '#']);
		const limited = filterStaticMentionItems(
			[
				{ id: 'alice', name: 'Alice' },
				{ id: '', name: 'Broken' },
				{ id: 'alex', name: 'Alex' },
			],
			'al',
			'@',
			2,
		);
		invariant(
			diff.operations.some(operation => operation.type === 'insert'),
			'revision diff did not insert',
		);
		invariant(mention?.query === 'al', 'mention query not matched');
		expectEqual(
			limited.map(item => mentionLabel(item)),
			['@Alice', '@Alex'],
			'mention filtering mismatch',
		);
		invariant(
			mentionThreadId({ id: 'Alice User', marker: '@' }) === 'mention-mention-alice-user',
			'mention thread id mismatch',
		);
		return { diffStats: diff.stats, mentionStart: mention.markerStart, limited: limited.length };
	},
};

const p15Flows: Record<string, SmokeFlow> = {
	'asset-normalization-srcset': () => {
		const asset = normalizeAssetRecord({
			id: 'hero',
			name: 'Hero image',
			category: 'hero',
			url: '/assets/hero/original.png',
			mimeType: 'image/png',
			alt: 'Hero alt',
			variants: [
				{ name: 'small', url: '/assets/hero/320.png', width: 320 },
				{ name: 'bad', url: 'javascript:alert(1)', width: 640 },
				{ name: 'large', url: '/assets/hero/960.png', width: 960 },
			],
		});
		invariant(asset?.id === 'hero', 'asset did not normalize');
		const srcset = createResponsiveSrcset(asset.variants ?? []);
		invariant(srcset === '/assets/hero/320.png 320w, /assets/hero/960.png 960w', 'unsafe srcset was not filtered');
		return { srcset };
	},
	'asset-repository-upload-search': async () => {
		const client = new InMemoryAssetManagerClient();
		const uploaded = await client.uploadAsset({
			file: new File(['png'], 'upload.png', { type: 'image/png' }),
			category: 'uploads',
			alt: 'Uploaded image',
		});
		const assets = await client.listAssets({ category: 'uploads', search: 'uploaded' });
		const categories = await client.listCategories();
		invariant(uploaded.id === 'asset-1', 'in-memory upload id mismatch');
		invariant(assets.length === 1 && assets[0]?.alt === 'Uploaded image', 'uploaded asset not searchable');
		invariant(categories[0]?.count === 1, 'category count missing upload');
		return { uploaded: uploaded.id, categories };
	},
	'base64-upload-adapter-progress': async () => {
		const updates: Array<{ percent?: number; loaded?: number; total?: number }> = [];
		const adapter = new Base64ImageUploadAdapter(
			{
				file: new File(['png'], 'tiny-pixel.png', { type: 'image/png' }),
				uploadId: 'u1',
				signal: new AbortController().signal,
				update: progress => updates.push(progress),
			},
			{
				enabled: true,
				maxBytes: 100,
				allowedMimeTypes: ['image/png'],
				inferAltFromFilename: true,
			},
		);
		const result = await adapter.upload();
		invariant(result.src.startsWith('data:image/png;base64,'), 'base64 adapter did not produce data URL');
		invariant(result.alt === 'tiny pixel', 'base64 adapter did not infer alt');
		invariant(
			updates.some(update => update.percent === 100),
			'base64 adapter did not report completion',
		);
		return { alt: result.alt, updates: updates.length };
	},
	'simple-upload-response-validation': () => {
		const urls = normalizeSimpleUploadResponse({
			default: '/uploads/tiny.png',
			'800': '/uploads/tiny-800.png',
			bad: 'javascript:alert(1)',
		});
		let rejected = false;
		try {
			normalizeSimpleUploadResponse({ sizes: '/uploads/tiny.png' });
		} catch (error) {
			rejected = String(error).includes('default URL');
		}
		invariant(urls.default === '/uploads/tiny.png', 'simple upload default URL missing');
		invariant(!('bad' in urls), 'simple upload kept unsafe URL');
		invariant(rejected, 'simple upload did not reject missing default URL');
		return { urlKeys: Object.keys(urls), rejected };
	},
	'uploadcare-like-safe-variants': () => {
		const asset = normalizeUploadcareLikeAsset({
			uuid: 'safe-1',
			default: '/safe/original.png',
			filename: 'Safe image',
			variants: [
				{ url: '/safe/320.png', width: 320 },
				{ url: 'javascript:alert(1)', width: 640 },
			],
		});
		invariant(asset?.id === 'safe-1', 'uploadcare-like asset did not normalize');
		const result = createUploadcareLikeImageResult(asset, {
			enabled: true,
			headers: {},
			withCredentials: false,
			maxBytes: 100,
			allowedMimeTypes: ['image/png'],
			transformations: [],
			defaultSizes: '100vw',
		});
		invariant(result.srcset === '/safe/320.png 320w', 'unsafe uploadcare variant was not filtered');
		return { src: result.src, srcset: result.srcset, sizes: result.sizes };
	},
};

const p16Flows: Record<string, SmokeFlow> = {
	'pdf-export-http-client': async () => {
		const calls: Array<{ input: string | URL | Request; init?: RequestInit }> = [];
		const result = await withMockFetch(
			async (input, init) => {
				calls.push({ input, init });
				return new Response(new Blob(['pdf'], { type: PDF_EXPORT_MIME_TYPE }), {
					status: 200,
					headers: { 'content-disposition': 'attachment; filename="server.pdf"' },
				});
			},
			() =>
				new HttpPdfExportClient('/export/pdf').exportPdf({
					html: '<p>Hello</p>',
					filename: 'client',
					pageSize: 'A4',
				}),
		);
		invariant(result.filename === 'server.pdf', 'PDF filename not read from content-disposition');
		invariant(result.blob.type === PDF_EXPORT_MIME_TYPE, 'PDF blob type mismatch');
		invariant(String(calls[0]?.init?.body).includes('"pageSize":"A4"'), 'PDF request body missing layout option');
		return { filename: result.filename, method: calls[0]?.init?.method };
	},
	'word-export-inline-styles': async () => {
		const html = inlineStyles('<p id="intro" class="lead" style="color: green; line-height: 1.2;">Hello</p>', {
			styleSheets: [
				'p { color: red; font-size: 12px; }',
				'.lead { font-size: 14px; line-height: 1.5 !important; }',
				'#intro { color: blue !important; }',
			],
		});
		const calls: Array<{ input: string | URL | Request; init?: RequestInit }> = [];
		const result = await withMockFetch(
			async (input, init) => {
				calls.push({ input, init });
				return new Response(new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }), {
					status: 200,
					headers: { 'content-disposition': 'attachment; filename="styled.docx"' },
				});
			},
			() => new HttpWordExportClient('/word/docx').exportWord({ html, filename: 'styled' }),
		);
		invariant(html.includes('color: blue !important'), 'inline style specificity not applied');
		invariant(result.filename === 'styled.docx', 'Word filename not read');
		invariant(String(calls[0]?.init?.body).includes('font-size: 14px'), 'Word request body missing inlined styles');
		return { filename: result.filename, html };
	},
	'import-word-http-client': async () => {
		const file = new Uint8Array([80, 75, 3, 4, 1, 2]);
		const calls: Array<{ input: string | URL | Request; init?: RequestInit }> = [];
		const result = await withMockFetch(
			async (input, init) => {
				calls.push({ input, init });
				return Response.json({
					html: '<p>Server</p>',
					filename: 'server.docx',
					messages: [{ type: 'warning', message: 'minor' }],
				});
			},
			() =>
				new HttpWordImportClient('/import/word').importWord({
					file,
					filename: 'client.docx',
					includeDefaultStyleMap: false,
				}),
		);
		const payload = JSON.parse(String(calls[0]?.init?.body)) as { dataBase64: string; options: unknown };
		invariant(result.mimeType === HTML_IMPORT_MIME_TYPE, 'import MIME type mismatch');
		invariant(payload.dataBase64 === bytesToBase64(file), 'import request did not base64 encode bytes');
		return { filename: result.filename, messages: result.messages.length, payloadOptions: payload.options };
	},
	'filename-and-css-parser-hardening': () => {
		const pdf = pdfFilenameFromDisposition("attachment; filename*=UTF-8''encoded%20name.pdf");
		const word = wordFilenameFromDisposition('attachment; filename="unsafe:/name.docx"');
		const parsed = parseStyleAttribute('background: url("a;b:c.png"); color: red !important;');
		const rules = parseCssRules('a[href="x,y"], .button { color: red; }', { inlineConditionalRules: false });
		invariant(pdf === 'encoded name.pdf', 'PDF RFC5987 filename failed');
		invariant(word === 'unsafe-name.docx', 'Word unsafe filename not normalized');
		expectEqual(
			parsed.map(item => item.property),
			['background', 'color'],
			'style parser split URL incorrectly',
		);
		expectEqual(
			rules.map(rule => rule.selector),
			['a[href="x,y"]', '.button'],
			'CSS selector parser split attribute comma',
		);
		return { pdf, word, normalized: [normalizePdfFilename('draft'), normalizeWordFilename('draft')] };
	},
	'import-export-error-branches': async () => {
		let importRejected = false;
		await withMockFetch(
			async () => new Response('no', { status: 500 }),
			async () => {
				try {
					await new HttpWordImportClient('/bad/import').importWord({ file: new Uint8Array([1]) });
				} catch (error) {
					importRejected = String(error).includes('HTTP 500');
				}
			},
		);
		let wordRejected = false;
		await withMockFetch(
			async () => new Response('no', { status: 503 }),
			async () => {
				try {
					await new HttpWordExportClient('/bad/export').exportWord({ html: '<p>x</p>' });
				} catch (error) {
					wordRejected = String(error).includes('HTTP 503');
				}
			},
		);
		invariant(importRejected, 'Word import HTTP error was not surfaced');
		invariant(wordRejected, 'Word export HTTP error was not surfaced');
		return { importRejected, wordRejected };
	},
};

const p17Flows: Record<string, SmokeFlow> = {
	'ai-core-provider-registry': async () => {
		const registry = new AiProviderRegistry();
		registry.register({
			id: 'gateway',
			label: 'Gateway',
			provider: {
				async *generate() {
					yield { text: 'ok' };
				},
			},
		});
		const prompt = promptToText([
			{ role: 'system', content: 'Rules' },
			{ role: 'user', content: 'Hi' },
		]);
		const text = await collect(registry.get('gateway').generate('x'));
		invariant(prompt === 'system: Rules\nuser: Hi', 'prompt text normalization mismatch');
		invariant(text === 'ok', 'registered provider did not stream text');
		return { providers: [...registry].length, prompt, messages: normalizePromptMessages('Hello') };
	},
	'ai-stream-parsers-and-http-provider': async () => {
		const plain = await collect(readPlainText(textResponse('plain')));
		const jsonLines = await collect(
			readJsonLinesText(textResponse('{"delta":{"text":"A"}}\n{"delta":{"text":"B"}}\n'), {
				textPaths: ['delta.text'],
			}),
		);
		const sse = await collect(
			readSseJsonText(textResponse('data: {"choices":[{"delta":{"content":"A"}}]}\n\ndata: [DONE]\n\n'), {
				textPaths: ['choices.0.delta.content'],
			}),
		);
		const provider = new HttpStreamingAiProvider({
			endpoint: '/gateway/chat',
			fetch: (async (_input, init) => {
				const headers = new Headers(init?.headers);
				invariant(headers.get('authorization') === 'Bearer token-1', 'AI token header missing');
				return textResponse(
					'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choices":[{"delta":{"content":"lo"}}]}\n\ndata: [DONE]\n\n',
					'text/event-stream',
				);
			}) as typeof fetch,
			getToken: staticTokenProvider('token-1'),
			buildBody: ({ prompt: inputPrompt, options }) => ({
				model: options.model,
				messages: normalizePromptMessages(inputPrompt),
				stream: true,
			}),
			parseResponse: response => readSseJsonText(response, { textPaths: ['choices.0.delta.content'] }),
		});
		const http = await collect(provider.generate('Draft', { model: 'local-model' }));
		invariant(
			plain === 'plain' && jsonLines === 'AB' && sse === 'A' && http === 'Hello',
			'AI stream parsing mismatch',
		);
		invariant(
			extractJsonText({ content_block_delta: { delta: { text: 'anthropic-like' } } }, [
				'content_block_delta.delta.text',
			]) === 'anthropic-like',
			'JSON path extraction mismatch',
		);
		return { plain, jsonLines, sse, http };
	},
	'ai-rate-limit-hook-errors': async () => {
		const events: string[] = [];
		const provider = new HttpStreamingAiProvider({
			endpoint: '/bad',
			fetch: (async () => new Response('nope', { status: 429 })) as typeof fetch,
			buildBody: () => ({}),
			parseResponse: response => readPlainText(response),
			rateLimiter: createRateLimitHook({
				beforeGenerate: context => events.push(`before:${context.rateLimitKey}`),
				afterGenerate: (_context, outcome) => events.push(`after:${outcome.characters}`),
				onError: (_context, error) => events.push(error instanceof Error ? error.name : 'unknown'),
			}),
		});
		let providerRejected = false;
		try {
			await collect(provider.generate('x', { rateLimitKey: 'tenant-a' }));
		} catch (error) {
			providerRejected = String(error).includes('429');
		}
		let now = 1_000;
		const limiter = new TokenBucketRateLimiter({ capacity: 1, refillIntervalMs: 50, maxWaitMs: 0, now: () => now });
		const context = { prompt: 'x', options: {}, requestId: 'r1', rateLimitKey: 'tenant' };
		await limiter.beforeGenerate(context);
		let limited = false;
		try {
			await limiter.beforeGenerate(context);
		} catch {
			limited = true;
		}
		now += 50;
		await limiter.beforeGenerate(context);
		invariant(providerRejected, 'HTTP 429 provider error not surfaced');
		invariant(limited, 'token bucket did not reject second request');
		return { events, providerRejected, limited };
	},
	'ai-review-translate-parsers': () => {
		const review = parseAiReviewResponse(
			'```json\n{"issues":[{"type":"style","quote":"very very","replacement":"very","reason":"Tighten."}]}\n```',
		);
		const translate = parseAiTranslateResponse(
			'```json\n{"segments":[{"segmentId":"s1","translation":"Bonjour"},{"id":"s2","replacement":"Monde"}]}\n```',
		);
		const reviewPrompt = buildAiReviewPrompt({ editor: {} as never, data: '<p>Hello</p>', maxIssues: 3 });
		const translatePrompt = buildAiTranslatePrompt({
			editor: {} as never,
			data: '<p>Hello</p>',
			targetLanguage: 'Spanish',
			segments: [{ id: 's1', text: ' Hello ' }],
		});
		invariant(review[0]?.category === 'style' && review[0].suggestedText === 'very', 'AI review parser failed');
		expectEqual(
			translate,
			[
				{ id: 's1', translatedText: 'Bonjour' },
				{ id: 's2', translatedText: 'Monde' },
			],
			'AI translate parser failed',
		);
		invariant(reviewPrompt[1]?.content.includes('Return at most 3 issues.'), 'review prompt missing max issues');
		invariant(
			translatePrompt[1]?.content.includes('Target language: Spanish.'),
			'translate prompt missing language',
		);
		invariant(
			preserveTranslationWhitespace(' Hello ', 'Hola') === ' Hola ',
			'translation whitespace not preserved',
		);
		return { review: review.length, translate: translate.length };
	},
	'ai-chat-and-quick-action-utilities': () => {
		const diff = diffText('abc', 'axc');
		const safeHtml = responseTextToSafeHtml('<b>Safe</b>\nLine');
		const messages = cloneMessagesForPrompt([
			{ id: 'm1', role: 'user', content: 'Hi', createdAt: 1, state: 'complete' },
			{ id: 'm2', role: 'assistant', content: 'Hello', createdAt: 2, state: 'complete' },
			{ id: 'm3', role: 'user', content: 'Improve it.', createdAt: 3, state: 'complete' },
		]);
		const editorContext = {
			data: '<p>Hello selected world</p>',
			selectedText: 'selected',
			truncated: false,
			maxCharacters: 100,
		};
		const shortcut = renderAiChatShortcutPrompt({
			editor: {} as never,
			shortcut: {
				id: 'translateFr',
				label: 'Translate FR',
				prompt: 'Translate "{{selection}}" from {{shortcutLabel}}. Content: {{content}}',
			},
			editorContext,
		});
		const prompt = buildAiChatPrompt({
			editor: {} as never,
			systemPrompt: 'Be precise.',
			editorContext,
			messages,
		});
		invariant(
			diff.some(part => part.kind === 'delete') && diff.some(part => part.kind === 'insert'),
			'quick-action diff missing edit runs',
		);
		invariant(safeHtml === '<p>&lt;b&gt;Safe&lt;/b&gt;</p><p>Line</p>', 'chat safe HTML escaped incorrectly');
		invariant(shortcut.includes('Translate "selected" from Translate FR.'), 'chat shortcut template failed');
		invariant(
			prompt[0]?.role === 'system' && prompt.at(-1)?.content === 'Improve it.',
			'chat prompt sequence mismatch',
		);
		return { diffKinds: diff.map(part => part.kind), promptMessages: prompt.length, safeHtml };
	},
};

const p21Flows: Record<string, SmokeFlow> = {
	'json-document-roundtrip-static-render': async () => {
		const source = await HeadlessEditor.create('<p>Static <strong>JSON</strong></p>', { plugins: TEST_PLUGINS });
		const target = await HeadlessEditor.create('', { plugins: TEST_PLUGINS });
		try {
			const json = editorToJson(source);
			invariant(json.format === JSON_DOCUMENT_FORMAT, 'JSON document format constant mismatch');
			assertJsonDocument(json);
			const encoded = stringifyJsonDocument(json);
			const parsed = parseJsonDocument(encoded);
			loadEditorFromJson(target, parsed);
			const html = await renderJsonToStaticHtml(parsed, { config: { plugins: TEST_PLUGINS } });
			invariant(target.getData() === '<p>Static <strong>JSON</strong></p>', 'JSON load did not preserve data');
			invariant(html === '<p>Static <strong>JSON</strong></p>', 'JSON static render mismatch');
			return { schemaVersion: parsed.schemaVersion, html, rootNames: Object.keys(parsed.roots) };
		} finally {
			await source.destroy();
			await target.destroy();
		}
	},
	'static-renderer-sanitizes-widget-output': async () => {
		const html = await renderStaticHtml('<p>Hello <strong>static</strong></p>', {
			config: { plugins: TEST_PLUGINS },
			widgetRenderers: {
				unknownWidget: () =>
					staticElement('aside', { onclick: 'alert(1)', href: 'javascript:alert(1)' }, [
						staticHtml('<script>alert(1)</script><strong onclick="alert(1)">safe</strong>'),
						staticText(' text'),
					]),
			},
		});
		invariant(html === '<p>Hello <strong>static</strong></p>', 'plain static render changed data');
		const custom = staticElement('aside', { class: 'rendered', href: 'javascript:alert(1)' }, [
			staticHtml('<script>alert(1)</script><strong onclick="alert(1)">safe</strong>'),
			staticText(' text'),
		]);
		invariant(JSON.stringify(custom).includes('rendered'), 'static descriptor missing class');
		return { html, descriptorType: custom.type };
	},
};

const PHASE_FLOWS: Record<string, Record<string, SmokeFlow>> = {
	P13: p13Flows,
	P14: p14Flows,
	P15: p15Flows,
	P16: p16Flows,
	P17: p17Flows,
	P21: p21Flows,
};

async function run(phase: string, flow: string): Promise<PhaseSmokeResult> {
	const phaseFlows = PHASE_FLOWS[phase];
	invariant(phaseFlows, `Unknown phase smoke group: ${phase}`);
	const runner = phaseFlows[flow];
	invariant(runner, `Unknown ${phase} smoke flow: ${flow}`);
	const summary = await runner();
	const output = document.querySelector('#phase-smoke-output');
	if (output) output.textContent = JSON.stringify({ phase, flow, summary }, null, 2);
	return { ok: true, phase, flow, summary };
}

function list(): Record<string, readonly string[]> {
	return Object.fromEntries(Object.entries(PHASE_FLOWS).map(([phase, flows]) => [phase, Object.keys(flows)]));
}

const win = window as SmokeWindow;
win.__editorPhaseSmoke = { run, list };
const status = document.querySelector('#phase-smoke-status');
if (status) status.textContent = 'ready';
