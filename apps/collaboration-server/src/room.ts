// SPDX-License-Identifier: MIT
// 房间管理 -- 多文档多用户的协同编辑房间

import type WebSocket from 'ws';
import type { OpEntry, ServerMessage, ServerOpRecord } from './types.js';
import { DocumentStore } from './document-store.js';
import { transformOps } from './ot-engine.js';

interface Client {
	id: string;
	ws: WebSocket;
	joinedAt: number;
	lastPing: number;
}

export class Room {
	readonly docId: string;
	readonly store: DocumentStore;
	private readonly _clients = new Map<string, Client>();

	constructor(docId: string, initialContent = '') {
		this.docId = docId;
		this.store = new DocumentStore(initialContent);
	}

	get clientCount(): number {
		return this._clients.size;
	}

	get clientIds(): string[] {
		return [...this._clients.keys()];
	}

	addClient(clientId: string, ws: WebSocket): void {
		this._clients.set(clientId, {
			id: clientId,
			ws,
			joinedAt: Date.now(),
			lastPing: Date.now(),
		});
	}

	removeClient(clientId: string): void {
		this._clients.delete(clientId);
	}

	hasClient(clientId: string): boolean {
		return this._clients.has(clientId);
	}

	/**
	 * 处理客户端提交的操作。
	 * 1. 如果客户端版本落后，对操作做transform
	 * 2. 应用到文档
	 * 3. ACK发起者
	 * 4. 广播给其他客户端
	 */
	handleOperation(clientId: string, clientVersion: number, ops: OpEntry[], requestId?: string): void {
		let transformedOps = ops;

		// 如果客户端基于的版本不是最新的，需要transform
		if (clientVersion < this.store.version) {
			const missedOps = this.store.getHistorySince(clientVersion);
			for (const record of missedOps) {
				if (record.clientId === clientId) continue; // 跳过自己的操作
				const [, clientTransformed] = transformOps(record.ops, transformedOps);
				transformedOps = clientTransformed;
			}
		}

		// 应用到文档
		const newVersion = this.store.applyOps(clientId, transformedOps);

		// ACK发起者
		this._send(clientId, {
			type: 'ack',
			version: newVersion,
			requestId,
		});

		// 广播给其他客户端
		for (const [id] of this._clients) {
			if (id === clientId) continue;
			this._send(id, {
				type: 'remote_op',
				docId: this.docId,
				clientId,
				version: newVersion,
				ops: transformedOps,
			});
		}
	}

	/**
	 * 发送同步消息（join响应）
	 */
	sendSync(clientId: string): void {
		this._send(clientId, {
			type: 'sync',
			docId: this.docId,
			version: this.store.version,
			content: this.store.content,
		});
	}

	/**
	 * 发送catchup（落后客户端的追赶）
	 */
	sendCatchup(clientId: string, fromVersion: number): void {
		if (!this.store.canCatchup(fromVersion)) {
			// 历史太旧，发送完整同步
			this.sendSync(clientId);
			return;
		}

		const ops = this.store.getHistorySince(fromVersion);
		this._send(clientId, {
			type: 'sync',
			docId: this.docId,
			version: this.store.version,
			content: this.store.content,
			ops,
		});
	}

	/**
	 * 更新客户端心跳时间
	 */
	updatePing(clientId: string): void {
		const client = this._clients.get(clientId);
		if (client) client.lastPing = Date.now();
	}

	/**
	 * 检测并清理超时的客户端
	 */
	cleanupStaleClients(timeoutMs = 30000): string[] {
		const now = Date.now();
		const stale: string[] = [];
		for (const [id, client] of this._clients) {
			if (now - client.lastPing > timeoutMs) {
				stale.push(id);
			}
		}
		for (const id of stale) {
			this._clients.delete(id);
		}
		return stale;
	}

	private _send(clientId: string, message: ServerMessage): void {
		const client = this._clients.get(clientId);
		if (!client) return;
		try {
			if (client.ws.readyState === client.ws.OPEN) {
				client.ws.send(JSON.stringify(message));
			}
		} catch {
			// 发送失败静默处理
		}
	}
}
