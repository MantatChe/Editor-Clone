// SPDX-License-Identifier: MIT
// Phase 3.2/3.3: 并发编辑模拟 + 网络条件 + 错误韧性测试

import { describe, expect, it } from 'vitest';
import type { EmitterEventInfo } from '@editor-clone/utils';
import {
	COLLABORATION_MESSAGE_TYPE,
	COLLABORATION_PROTOCOL_VERSION,
	CollaborationClient,
	decodeCollaborationMessage,
	type CollaborationAcceptedOperation,
	type CollaborationMessage,
	type CollaborationQueuedOperation,
	type CollaborationSerializedOperation,
} from '../src/index.js';

// --- 辅助工具 ---

const noop = (baseVersion: number): CollaborationSerializedOperation => ({
	__type: 'noop',
	schemaVersion: 1,
	baseVersion,
});

class FakeSocket {
	readonly sent: string[] = [];
	readyState = 0;
	closed = false;
	private readonly _listeners = new Map<string, Set<(event: unknown) => void>>();

	send(data: string): void { this.sent.push(data); }
	close(): void { this.closed = true; this.readyState = 3; this.emit('close'); }

	addEventListener(type: string, listener: (event: unknown) => void): void {
		let listeners = this._listeners.get(type);
		if (!listeners) { listeners = new Set(); this._listeners.set(type, listeners); }
		listeners.add(listener);
	}

	removeEventListener(type: string, listener: (event: unknown) => void): void {
		this._listeners.get(type)?.delete(listener);
	}

	emit(type: string, event: unknown = {}): void {
		if (type === 'open') this.readyState = 1;
		if (type === 'close') this.readyState = 3;
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}
}

function createClient(
	socket: FakeSocket,
	clientId: string,
	extra: Partial<ConstructorParameters<typeof CollaborationClient>[0]> = {},
): CollaborationClient {
	let idCounter = 0;
	return new CollaborationClient({
		documentId: 'doc-1',
		clientId,
		sessionId: `session-${clientId}`,
		socket,
		now: () => 1_000,
		idFactory: () => `${clientId}-id-${idCounter++}`,
		...extra,
	});
}

function serverAck(
	requestId: string,
	serverVersion: number,
	operation = noop(0),
): CollaborationMessage {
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

function remoteOperation(
	clientId: string,
	serverVersion: number,
	operation = noop(0),
): CollaborationMessage {
	return {
		type: COLLABORATION_MESSAGE_TYPE,
		schemaVersion: COLLABORATION_PROTOCOL_VERSION,
		kind: 'operation',
		documentId: 'doc-1',
		clientId,
		sentAt: 2_000,
		requestId: `${clientId}-${serverVersion}`,
		baseVersion: operation.baseVersion,
		serverVersion,
		operation,
	};
}

// --- 测试 ---

describe('ConcurrentEditing: 操作提交与排队', () => {
	it('多个操作全部进入pending队列', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		client.connect();
		socket.emit('open');

		client.submitOperation(noop(0), { requestId: 'op-1' });
		client.submitOperation(noop(0), { requestId: 'op-2' });
		client.submitOperation(noop(0), { requestId: 'op-3' });

		expect(client.pending.map(p => p.requestId)).toEqual(['op-1', 'op-2', 'op-3']);
	});

	it('ack后pending队列移除已确认操作', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice', {
			transformOperations: (pending: CollaborationQueuedOperation) => [
				{ ...pending.operation, baseVersion: pending.operation.baseVersion + 1 },
			],
		});
		client.connect();
		socket.emit('open');

		client.submitOperation(noop(0), { requestId: 'op-1' });
		client.submitOperation(noop(0), { requestId: 'op-2' });
		expect(client.pending).toHaveLength(2);

		// Ack第一个
		client.receiveMessage(serverAck('op-1', 1));
		expect(client.pending).toHaveLength(1);
		expect(client.pending[0]!.requestId).toBe('op-2');
		expect(client.baseVersion).toBe(1);
	});

	it('5个操作逐个ack全部清空', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice', {
			transformOperations: (pending: CollaborationQueuedOperation) => [
				{ ...pending.operation, baseVersion: pending.operation.baseVersion + 1 },
			],
		});
		client.connect();
		socket.emit('open');

		for (let i = 0; i < 5; i++) {
			client.submitOperation(noop(i), { requestId: `op-${i}` });
		}
		expect(client.pending).toHaveLength(5);

		for (let i = 0; i < 5; i++) {
			client.receiveMessage(serverAck(`op-${i}`, i + 1));
		}
		expect(client.pending).toHaveLength(0);
		expect(client.baseVersion).toBe(5);
	});
});

describe('ConcurrentEditing: 远程操作处理', () => {
	it('远程操作触发operation事件', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		const received: CollaborationAcceptedOperation[] = [];
		client.on('operation', (_info: EmitterEventInfo, event: unknown) => {
			received.push((event as { accepted: CollaborationAcceptedOperation }).accepted);
		});

		client.connect();
		socket.emit('open');
		client.receiveMessage(remoteOperation('bob', 1));

		expect(received).toHaveLength(1);
		expect(received[0]!.clientId).toBe('bob');
	});

	it('远程操作更新baseVersion', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		client.connect();
		socket.emit('open');

		expect(client.baseVersion).toBe(0);
		client.receiveMessage(remoteOperation('bob', 5));
		expect(client.baseVersion).toBe(5);
	});

	it('远程操作到来时transform pending队列', () => {
		const socket = new FakeSocket();
		const transforms: string[] = [];
		const client = createClient(socket, 'alice', {
			transformOperations: (pending: CollaborationQueuedOperation, accepted: CollaborationAcceptedOperation) => {
				transforms.push(`${pending.requestId}<-${accepted.requestId}`);
				return [{ ...pending.operation, baseVersion: accepted.serverVersion }];
			},
		});
		client.connect();
		socket.emit('open');

		client.submitOperation(noop(0), { requestId: 'local-1', broadcast: false });
		client.receiveMessage(remoteOperation('bob', 4));

		expect(transforms).toHaveLength(1);
		expect(transforms[0]).toBe('local-1<-bob-4');
		expect(client.pending[0]!.operation.baseVersion).toBe(4);
	});

	it('交替本地和远程操作不崩溃', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice', {
			transformOperations: (pending: CollaborationQueuedOperation, accepted: CollaborationAcceptedOperation) => [
				{ ...pending.operation, baseVersion: accepted.serverVersion },
			],
		});
		client.connect();
		socket.emit('open');

		for (let i = 0; i < 10; i++) {
			client.submitOperation(noop(i), { requestId: `local-${i}`, broadcast: false });
			client.receiveMessage(remoteOperation('bob', i + 1));
		}

		expect(client.connectionState).toBe('connected');
		expect(client.pending.length).toBeGreaterThan(0);
	});
});

describe('ConcurrentEditing: 连接状态管理', () => {
	it('连接状态从connecting->connected', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		const states: string[] = [];
		client.on('change:connectionState', (_info: EmitterEventInfo, state: unknown) =>
			states.push(state as string)
		);
		client.connect();
		expect(client.connectionState).toBe('connecting');
		socket.emit('open');
		expect(client.connectionState).toBe('connected');
		expect(states).toContain('connecting');
		expect(states).toContain('connected');
	});

	it('断连后状态变为reconnecting', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		client.connect();
		socket.emit('open');

		socket.emit('close');
		expect(client.connectionState).toBe('reconnecting');
	});

	it('destroy后connectionState变为disconnected', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		client.connect();
		socket.emit('open');

		client.destroy();
		expect(client.connectionState).toBe('disconnected');
	});

	it('未连接时submitOperation不崩溃', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		// 未connect
		expect(() => {
			client.submitOperation(noop(0), { requestId: 'pending-1', broadcast: false });
		}).not.toThrow();
		expect(client.pending).toHaveLength(1);
	});
});

describe('ConcurrentEditing: Catchup协议', () => {
	it('connect后发送hello和catchup消息', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice', { baseVersion: 5 });
		client.connect();
		socket.emit('open');

		const messages = socket.sent.map(s => decodeCollaborationMessage(s));
		const hello = messages.find(m => m.kind === 'hello');
		const catchup = messages.find(m => m.kind === 'catchup');

		expect(hello).toBeDefined();
		expect(hello).toMatchObject({ documentId: 'doc-1', clientId: 'alice', lastKnownVersion: 5 });
		expect(catchup).toBeDefined();
	});

	it('断连重连后重新发送hello和catchup', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice', { baseVersion: 3 });
		client.connect();
		socket.emit('open');
		socket.sent.length = 0;

		// 断连重连
		socket.emit('close');
		socket.emit('open');

		const messages = socket.sent.map(s => decodeCollaborationMessage(s));
		expect(messages.some(m => m.kind === 'hello')).toBe(true);
		expect(messages.some(m => m.kind === 'catchup')).toBe(true);
	});
});

describe('ConcurrentEditing: 错误韧性', () => {
	it('WebSocket error事件不崩溃', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		client.connect();
		socket.emit('open');
		expect(() => socket.emit('error', new Error('WebSocket error'))).not.toThrow();
	});

	it('destroy后receiveMessage不崩溃', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		client.connect();
		socket.emit('open');
		client.destroy();
		// destroy后调用receiveMessage不应该崩溃
		expect(() => client.receiveMessage(remoteOperation('bob', 1))).not.toThrow();
	});

	it('收到自己的operation消息（非ack）不崩溃', () => {
		const socket = new FakeSocket();
		const client = createClient(socket, 'alice');
		client.connect();
		socket.emit('open');
		// 收到自己发的operation（通常不应该发生，但测试韧性）
		expect(() => client.receiveMessage(remoteOperation('alice', 1))).not.toThrow();
	});
});
