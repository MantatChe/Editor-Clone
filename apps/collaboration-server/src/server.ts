// SPDX-License-Identifier: MIT
// 协同编辑WebSocket服务器

import { WebSocketServer, type WebSocket } from 'ws';
import { Room } from './room.js';
import type { ClientMessage } from './types.js';

export interface CollaborationServerOptions {
	port?: number;
	host?: string;
	heartbeatInterval?: number;  // 心跳检测间隔 (ms)
	heartbeatTimeout?: number;   // 心跳超时 (ms)
}

export class CollaborationServer {
	private readonly _rooms = new Map<string, Room>();
	private readonly _clientRooms = new Map<WebSocket, { docId: string; clientId: string }>();
	private _wss: WebSocketServer | null = null;
	private _heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	private readonly _heartbeatInterval: number;
	private readonly _heartbeatTimeout: number;

	constructor(private readonly _options: CollaborationServerOptions = {}) {
		this._heartbeatInterval = _options.heartbeatInterval ?? 10000;
		this._heartbeatTimeout = _options.heartbeatTimeout ?? 30000;
	}

	get rooms(): ReadonlyMap<string, Room> {
		return this._rooms;
	}

	/**
	 * 启动服务器
	 */
	start(): Promise<void> {
		return new Promise((resolve, reject) => {
			const port = this._options.port ?? 8080;
			const host = this._options.host ?? '0.0.0.0';

			this._wss = new WebSocketServer({ port, host }, () => {
				console.log(`Collaboration server listening on ${host}:${port}`);
				resolve();
			});

			this._wss.on('error', reject);

			this._wss.on('connection', (ws) => {
				this._handleConnection(ws);
			});

			// 启动心跳检测
			this._heartbeatTimer = setInterval(() => {
				this._checkHeartbeats();
			}, this._heartbeatInterval);
		});
	}

	/**
	 * 优雅关闭服务器
	 */
	async stop(): Promise<void> {
		if (this._heartbeatTimer) {
			clearInterval(this._heartbeatTimer);
			this._heartbeatTimer = null;
		}

		// 关闭所有客户端连接
		if (this._wss) {
			for (const client of this._wss.clients) {
				client.close(1001, 'Server shutting down');
			}
		}

		return new Promise((resolve) => {
			if (this._wss) {
				this._wss.close(() => {
					this._wss = null;
					this._rooms.clear();
					this._clientRooms.clear();
					resolve();
				});
			} else {
				resolve();
			}
		});
	}

	/**
	 * 获取或创建房间
	 */
	getOrCreateRoom(docId: string, initialContent = ''): Room {
		let room = this._rooms.get(docId);
		if (!room) {
			room = new Room(docId, initialContent);
			this._rooms.set(docId, room);
		}
		return room;
	}

	private _handleConnection(ws: WebSocket): void {
		ws.on('message', (data) => {
			try {
				const message = JSON.parse(String(data)) as ClientMessage;
				this._handleMessage(ws, message);
			} catch {
				this._sendError(ws, 'PARSE_ERROR', 'Invalid JSON message');
			}
		});

		ws.on('close', () => {
			this._handleDisconnect(ws);
		});

		ws.on('error', () => {
			this._handleDisconnect(ws);
		});
	}

	private _handleMessage(ws: WebSocket, message: ClientMessage): void {
		switch (message.type) {
			case 'join':
				this._handleJoin(ws, message.docId, message.clientId);
				break;

			case 'op':
				this._handleOp(ws, message);
				break;

			case 'catchup':
				this._handleCatchup(ws, message.docId, message.clientId, message.fromVersion);
				break;

			case 'ping':
				this._handlePing(ws);
				break;

			default:
				this._sendError(ws, 'UNKNOWN_TYPE', `Unknown message type`);
		}
	}

	private _handleJoin(ws: WebSocket, docId: string, clientId: string): void {
		const room = this.getOrCreateRoom(docId);

		// 如果已在其他房间，先离开
		const existing = this._clientRooms.get(ws);
		if (existing) {
			const oldRoom = this._rooms.get(existing.docId);
			oldRoom?.removeClient(existing.clientId);
		}

		room.addClient(clientId, ws);
		this._clientRooms.set(ws, { docId, clientId });

		// 发送当前文档状态
		room.sendSync(clientId);
	}

	private _handleOp(ws: WebSocket, message: ClientMessage & { type: 'op' }): void {
		const info = this._clientRooms.get(ws);
		if (!info) {
			this._sendError(ws, 'NOT_JOINED', 'Must join a room first');
			return;
		}

		const room = this._rooms.get(info.docId);
		if (!room) {
			this._sendError(ws, 'ROOM_NOT_FOUND', 'Room not found');
			return;
		}

		room.handleOperation(info.clientId, message.version, message.ops, message.requestId);
	}

	private _handleCatchup(ws: WebSocket, docId: string, clientId: string, fromVersion: number): void {
		const room = this._rooms.get(docId);
		if (!room) {
			this._sendError(ws, 'ROOM_NOT_FOUND', 'Room not found');
			return;
		}

		room.sendCatchup(clientId, fromVersion);
	}

	private _handlePing(ws: WebSocket): void {
		const info = this._clientRooms.get(ws);
		if (info) {
			const room = this._rooms.get(info.docId);
			room?.updatePing(info.clientId);
		}
		try {
			ws.send(JSON.stringify({ type: 'pong' }));
		} catch {
			// 静默
		}
	}

	private _handleDisconnect(ws: WebSocket): void {
		const info = this._clientRooms.get(ws);
		if (info) {
			const room = this._rooms.get(info.docId);
			room?.removeClient(info.clientId);

			// 清理空房间
			if (room && room.clientCount === 0) {
				this._rooms.delete(info.docId);
			}
		}
		this._clientRooms.delete(ws);
	}

	private _checkHeartbeats(): void {
		for (const [docId, room] of this._rooms) {
			const stale = room.cleanupStaleClients(this._heartbeatTimeout);
			for (const clientId of stale) {
				// 找到对应的ws并清理
				for (const [ws, info] of this._clientRooms) {
					if (info.docId === docId && info.clientId === clientId) {
						this._clientRooms.delete(ws);
						try { ws.close(1000, 'Heartbeat timeout'); } catch { /* */ }
					}
				}
			}
			if (room.clientCount === 0) {
				this._rooms.delete(docId);
			}
		}
	}

	private _sendError(ws: WebSocket, code: string, message: string): void {
		try {
			ws.send(JSON.stringify({ type: 'error', code, message }));
		} catch {
			// 静默
		}
	}
}

// 如果直接运行此文件，启动服务器
const isMainModule = typeof process !== 'undefined' &&
	process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js');

if (isMainModule) {
	const server = new CollaborationServer({
		port: Number(process.env.PORT ?? 8080),
	});
	server.start().catch(console.error);

	process.on('SIGINT', async () => {
		console.log('Shutting down...');
		await server.stop();
		process.exit(0);
	});
}
