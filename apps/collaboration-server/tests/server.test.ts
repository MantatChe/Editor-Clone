// SPDX-License-Identifier: MIT
// 协同编辑服务器集成测试

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import WebSocket from 'ws';
import { CollaborationServer } from '../src/server.js';
import { applyOps, transformOps } from '../src/ot-engine.js';
import { DocumentStore } from '../src/document-store.js';
import type { ServerMessage, OpEntry } from '../src/types.js';

// ========== OT Engine 单元测试 ==========

describe('OT Engine: applyOps', () => {
	it('insert在开头', () => {
		expect(applyOps('hello', [{ kind: 'insert', pos: 0, text: 'say ' }])).toBe('say hello');
	});

	it('insert在末尾', () => {
		expect(applyOps('hello', [{ kind: 'insert', pos: 5, text: ' world' }])).toBe('hello world');
	});

	it('insert在中间', () => {
		expect(applyOps('hllo', [{ kind: 'insert', pos: 1, text: 'e' }])).toBe('hello');
	});

	it('delete操作', () => {
		expect(applyOps('hello world', [{ kind: 'delete', pos: 5, count: 6 }])).toBe('hello');
	});

	it('多个操作序列', () => {
		const result = applyOps('hello', [
			{ kind: 'insert', pos: 5, text: ' world' },
			{ kind: 'delete', pos: 0, count: 5 },
		]);
		// insert at 5 (+6 offset), then delete at 0+6=6 count 5 -> 'hello '
		expect(result).toBe('hello ');
	});

	it('空操作不改变', () => {
		expect(applyOps('hello', [])).toBe('hello');
	});

	it('retain不改变内容', () => {
		expect(applyOps('hello', [{ kind: 'retain', pos: 0, count: 5 }])).toBe('hello');
	});
});

describe('OT Engine: transformOps', () => {
	it('两个insert不同位置', () => {
		const a: OpEntry[] = [{ kind: 'insert', pos: 0, text: 'A' }];
		const b: OpEntry[] = [{ kind: 'insert', pos: 5, text: 'B' }];
		const [aPrime, bPrime] = transformOps(a, b);

		// A在B前面，B'的pos应该+1
		const doc = 'hello';
		const viaA = applyOps(applyOps(doc, a), bPrime);
		const viaB = applyOps(applyOps(doc, b), aPrime);
		expect(viaA).toBe(viaB);
	});

	it('两个insert相同位置', () => {
		const a: OpEntry[] = [{ kind: 'insert', pos: 3, text: 'A' }];
		const b: OpEntry[] = [{ kind: 'insert', pos: 3, text: 'B' }];
		const [aPrime, bPrime] = transformOps(a, b);

		const doc = 'hello';
		const viaA = applyOps(applyOps(doc, a), bPrime);
		const viaB = applyOps(applyOps(doc, b), aPrime);
		expect(viaA).toBe(viaB);
	});

	it('insert和delete不重叠', () => {
		const a: OpEntry[] = [{ kind: 'insert', pos: 0, text: 'X' }];
		const b: OpEntry[] = [{ kind: 'delete', pos: 3, count: 2 }];
		const [aPrime, bPrime] = transformOps(a, b);

		const doc = 'hello';
		const viaA = applyOps(applyOps(doc, a), bPrime);
		const viaB = applyOps(applyOps(doc, b), aPrime);
		expect(viaA).toBe(viaB);
	});

	it('两个delete不重叠', () => {
		const a: OpEntry[] = [{ kind: 'delete', pos: 0, count: 2 }];
		const b: OpEntry[] = [{ kind: 'delete', pos: 3, count: 2 }];
		const [aPrime, bPrime] = transformOps(a, b);

		const doc = 'hello';
		const viaA = applyOps(applyOps(doc, a), bPrime);
		const viaB = applyOps(applyOps(doc, b), aPrime);
		expect(viaA).toBe(viaB);
	});

	it('两个delete重叠', () => {
		const a: OpEntry[] = [{ kind: 'delete', pos: 1, count: 3 }];
		const b: OpEntry[] = [{ kind: 'delete', pos: 2, count: 3 }];
		const [aPrime, bPrime] = transformOps(a, b);

		const doc = 'hello';
		const viaA = applyOps(applyOps(doc, a), bPrime);
		const viaB = applyOps(applyOps(doc, b), aPrime);
		expect(viaA).toBe(viaB);
	});
});

// ========== DocumentStore 单元测试 ==========

describe('DocumentStore', () => {
	it('初始状态', () => {
		const store = new DocumentStore('hello');
		expect(store.content).toBe('hello');
		expect(store.version).toBe(0);
	});

	it('应用操作更新版本', () => {
		const store = new DocumentStore('hello');
		const v = store.applyOps('client1', [{ kind: 'insert', pos: 5, text: ' world' }]);
		expect(v).toBe(1);
		expect(store.content).toBe('hello world');
		expect(store.version).toBe(1);
	});

	it('历史记录', () => {
		const store = new DocumentStore('');
		store.applyOps('c1', [{ kind: 'insert', pos: 0, text: 'A' }]);
		store.applyOps('c2', [{ kind: 'insert', pos: 1, text: 'B' }]);
		expect(store.history.length).toBe(2);
		expect(store.history[0]!.clientId).toBe('c1');
		expect(store.history[1]!.clientId).toBe('c2');
	});

	it('getHistorySince返回部分历史', () => {
		const store = new DocumentStore('');
		store.applyOps('c1', [{ kind: 'insert', pos: 0, text: 'A' }]);
		store.applyOps('c2', [{ kind: 'insert', pos: 1, text: 'B' }]);
		store.applyOps('c3', [{ kind: 'insert', pos: 2, text: 'C' }]);

		const since1 = store.getHistorySince(1);
		expect(since1.length).toBe(2);
		expect(since1[0]!.version).toBe(2);
	});

	it('canCatchup检查', () => {
		const store = new DocumentStore('');
		store.applyOps('c1', [{ kind: 'insert', pos: 0, text: 'A' }]);
		expect(store.canCatchup(0)).toBe(true);
		expect(store.canCatchup(1)).toBe(true);
	});
});

// ========== WebSocket服务器集成测试 ==========

describe('CollaborationServer: WebSocket集成', () => {
	let server: CollaborationServer;
	let port: number;

	beforeEach(async () => {
		port = 9100 + Math.floor(Math.random() * 900);
		server = new CollaborationServer({ port, heartbeatInterval: 60000, heartbeatTimeout: 60000 });
		await server.start();
	});

	afterEach(async () => {
		await server.stop();
	});

	function createClient(): Promise<WebSocket> {
		return new Promise((resolve, reject) => {
			const ws = new WebSocket(`ws://127.0.0.1:${port}`);
			ws.on('open', () => resolve(ws));
			ws.on('error', reject);
		});
	}

	function waitForMessage(ws: WebSocket, timeout = 5000): Promise<ServerMessage> {
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error('Timeout waiting for message')), timeout);
			ws.once('message', (data) => {
				clearTimeout(timer);
				resolve(JSON.parse(String(data)));
			});
		});
	}

	function sendJson(ws: WebSocket, msg: unknown): void {
		ws.send(JSON.stringify(msg));
	}

	it('客户端连接和断开', async () => {
		const ws = await createClient();
		expect(ws.readyState).toBe(WebSocket.OPEN);
		ws.close();
		await new Promise(r => setTimeout(r, 100));
	});

	it('join返回sync消息', async () => {
		const ws = await createClient();
		sendJson(ws, { type: 'join', docId: 'doc1', clientId: 'c1' });
		const msg = await waitForMessage(ws);
		expect(msg.type).toBe('sync');
		expect((msg as { docId: string }).docId).toBe('doc1');
		expect((msg as { version: number }).version).toBe(0);
		expect((msg as { content: string }).content).toBe('');
		ws.close();
	});

	it('单客户端操作和ACK', async () => {
		const ws = await createClient();
		sendJson(ws, { type: 'join', docId: 'doc1', clientId: 'c1' });
		await waitForMessage(ws); // sync

		sendJson(ws, {
			type: 'op', docId: 'doc1', clientId: 'c1', version: 0,
			ops: [{ kind: 'insert', pos: 0, text: 'Hello' }],
			requestId: 'req1',
		});
		const ack = await waitForMessage(ws);
		expect(ack.type).toBe('ack');
		expect((ack as { version: number }).version).toBe(1);
		expect((ack as { requestId: string }).requestId).toBe('req1');
		ws.close();
	});

	it('双客户端: 操作广播', async () => {
		const ws1 = await createClient();
		const ws2 = await createClient();

		// 两个客户端加入同一房间
		sendJson(ws1, { type: 'join', docId: 'doc1', clientId: 'c1' });
		await waitForMessage(ws1); // sync

		sendJson(ws2, { type: 'join', docId: 'doc1', clientId: 'c2' });
		await waitForMessage(ws2); // sync

		// c1发送操作
		sendJson(ws1, {
			type: 'op', docId: 'doc1', clientId: 'c1', version: 0,
			ops: [{ kind: 'insert', pos: 0, text: 'Hello' }],
		});

		const ack = await waitForMessage(ws1);
		expect(ack.type).toBe('ack');

		// c2应该收到广播
		const broadcast = await waitForMessage(ws2);
		expect(broadcast.type).toBe('remote_op');
		expect((broadcast as { clientId: string }).clientId).toBe('c1');

		ws1.close();
		ws2.close();
	});

	it('双客户端并发编辑收敛', async () => {
		const ws1 = await createClient();
		const ws2 = await createClient();

		// 预置文档内容
		server.getOrCreateRoom('doc2', 'hello');

		sendJson(ws1, { type: 'join', docId: 'doc2', clientId: 'c1' });
		const sync1 = await waitForMessage(ws1);
		expect((sync1 as { content: string }).content).toBe('hello');

		sendJson(ws2, { type: 'join', docId: 'doc2', clientId: 'c2' });
		const sync2 = await waitForMessage(ws2);
		expect((sync2 as { content: string }).content).toBe('hello');

		// c1在开头插入'A'
		sendJson(ws1, {
			type: 'op', docId: 'doc2', clientId: 'c1', version: 0,
			ops: [{ kind: 'insert', pos: 0, text: 'A' }],
		});

		// c2在末尾插入'B'（也基于版本0）
		sendJson(ws2, {
			type: 'op', docId: 'doc2', clientId: 'c2', version: 0,
			ops: [{ kind: 'insert', pos: 5, text: 'B' }],
		});

		// 等待所有消息处理完
		await new Promise(r => setTimeout(r, 500));

		// 验证服务器文档状态收敛
		const room = server.rooms.get('doc2');
		expect(room).toBeDefined();
		const content = room!.store.content;
		// 应该包含A, hello, B (顺序可能是AhelloB或AhellBo等)
		expect(content).toContain('A');
		expect(content).toContain('hello');
		expect(content).toContain('B');
		expect(content.length).toBe(7); // 'A' + 'hello' + 'B'

		ws1.close();
		ws2.close();
	});

	it('三客户端同时编辑', async () => {
		server.getOrCreateRoom('doc3', 'base');

		const clients = await Promise.all([createClient(), createClient(), createClient()]);

		for (let i = 0; i < 3; i++) {
			sendJson(clients[i]!, { type: 'join', docId: 'doc3', clientId: `c${i}` });
			await waitForMessage(clients[i]!); // sync
		}

		// 三个客户端同时在不同位置插入
		sendJson(clients[0]!, {
			type: 'op', docId: 'doc3', clientId: 'c0', version: 0,
			ops: [{ kind: 'insert', pos: 0, text: 'X' }],
		});
		sendJson(clients[1]!, {
			type: 'op', docId: 'doc3', clientId: 'c1', version: 0,
			ops: [{ kind: 'insert', pos: 2, text: 'Y' }],
		});
		sendJson(clients[2]!, {
			type: 'op', docId: 'doc3', clientId: 'c2', version: 0,
			ops: [{ kind: 'insert', pos: 4, text: 'Z' }],
		});

		await new Promise(r => setTimeout(r, 500));

		const room = server.rooms.get('doc3');
		const content = room!.store.content;
		expect(content).toContain('X');
		expect(content).toContain('Y');
		expect(content).toContain('Z');
		// 插入可能分割原始单词，只验证所有字符都在
		expect(content.length).toBe(7); // 'base' + X + Y + Z

		for (const c of clients) c.close();
	});

	it('catchup: 落后客户端追赶', async () => {
		server.getOrCreateRoom('doc4', 'start');

		const ws1 = await createClient();
		sendJson(ws1, { type: 'join', docId: 'doc4', clientId: 'c1' });
		await waitForMessage(ws1); // sync

		// c1做几次操作
		sendJson(ws1, {
			type: 'op', docId: 'doc4', clientId: 'c1', version: 0,
			ops: [{ kind: 'insert', pos: 5, text: '!' }],
		});
		await waitForMessage(ws1); // ack v1

		sendJson(ws1, {
			type: 'op', docId: 'doc4', clientId: 'c1', version: 1,
			ops: [{ kind: 'insert', pos: 6, text: '!' }],
		});
		await waitForMessage(ws1); // ack v2

		// c2加入并请求catchup
		const ws2 = await createClient();
		sendJson(ws2, { type: 'join', docId: 'doc4', clientId: 'c2' });
		const syncMsg = await waitForMessage(ws2);

		expect(syncMsg.type).toBe('sync');
		expect((syncMsg as { content: string }).content).toBe('start!!');
		expect((syncMsg as { version: number }).version).toBe(2);

		ws1.close();
		ws2.close();
	});

	it('ping/pong心跳', async () => {
		const ws = await createClient();
		sendJson(ws, { type: 'join', docId: 'doc5', clientId: 'c1' });
		await waitForMessage(ws); // sync

		sendJson(ws, { type: 'ping' });
		const pong = await waitForMessage(ws);
		expect(pong.type).toBe('pong');

		ws.close();
	});

	it('客户端断开后房间清理', async () => {
		const ws = await createClient();
		sendJson(ws, { type: 'join', docId: 'doc6', clientId: 'c1' });
		await waitForMessage(ws); // sync

		expect(server.rooms.has('doc6')).toBe(true);

		ws.close();
		await new Promise(r => setTimeout(r, 200));

		// 空房间应该被清理
		expect(server.rooms.has('doc6')).toBe(false);
	});

	it('无效JSON返回error', async () => {
		const ws = await createClient();
		ws.send('not json!!!');
		const msg = await waitForMessage(ws);
		expect(msg.type).toBe('error');
		expect((msg as { code: string }).code).toBe('PARSE_ERROR');
		ws.close();
	});

	it('未join就发op返回error', async () => {
		const ws = await createClient();
		sendJson(ws, {
			type: 'op', docId: 'doc1', clientId: 'c1', version: 0,
			ops: [{ kind: 'insert', pos: 0, text: 'X' }],
		});
		const msg = await waitForMessage(ws);
		expect(msg.type).toBe('error');
		expect((msg as { code: string }).code).toBe('NOT_JOINED');
		ws.close();
	});

	it('服务器优雅关闭', async () => {
		const ws = await createClient();
		sendJson(ws, { type: 'join', docId: 'doc7', clientId: 'c1' });
		await waitForMessage(ws);

		await server.stop();

		// 连接应该已关闭
		await new Promise(r => setTimeout(r, 200));
		expect(ws.readyState).toBe(WebSocket.CLOSED);

		// 重新启动服务器供afterEach的stop()不报错
		server = new CollaborationServer({ port, heartbeatInterval: 60000, heartbeatTimeout: 60000 });
		await server.start();
	});

	it('多文档隔离', async () => {
		server.getOrCreateRoom('docA', 'aaa');
		server.getOrCreateRoom('docB', 'bbb');

		const ws1 = await createClient();
		const ws2 = await createClient();

		sendJson(ws1, { type: 'join', docId: 'docA', clientId: 'c1' });
		const syncA = await waitForMessage(ws1);
		expect((syncA as { content: string }).content).toBe('aaa');

		sendJson(ws2, { type: 'join', docId: 'docB', clientId: 'c2' });
		const syncB = await waitForMessage(ws2);
		expect((syncB as { content: string }).content).toBe('bbb');

		// c1在docA操作不影响docB
		sendJson(ws1, {
			type: 'op', docId: 'docA', clientId: 'c1', version: 0,
			ops: [{ kind: 'insert', pos: 3, text: 'X' }],
		});
		await waitForMessage(ws1); // ack

		expect(server.rooms.get('docA')!.store.content).toBe('aaaX');
		expect(server.rooms.get('docB')!.store.content).toBe('bbb');

		ws1.close();
		ws2.close();
	});
});
