// SPDX-License-Identifier: MIT
// 协议消息类型定义

/** 客户端发送的操作 */
export interface ClientOperation {
	type: 'op';
	docId: string;
	clientId: string;
	version: number; // 客户端基于的版本号
	ops: OpEntry[];
	requestId?: string;
}

/** 单个操作条目 (简化的OT操作) */
export interface OpEntry {
	kind: 'insert' | 'delete' | 'retain';
	pos: number;
	text?: string;      // insert用
	count?: number;     // delete/retain用
}

/** 客户端加入房间 */
export interface JoinMessage {
	type: 'join';
	docId: string;
	clientId: string;
}

/** 客户端请求catchup */
export interface CatchupRequest {
	type: 'catchup';
	docId: string;
	clientId: string;
	fromVersion: number;
}

/** 心跳 */
export interface PingMessage {
	type: 'ping';
}

export interface PongMessage {
	type: 'pong';
}

/** 服务器确认操作 */
export interface AckMessage {
	type: 'ack';
	version: number;
	requestId?: string;
}

/** 服务器广播操作给其他客户端 */
export interface BroadcastOp {
	type: 'remote_op';
	docId: string;
	clientId: string; // 操作发起者
	version: number;  // 服务器分配的版本号
	ops: OpEntry[];
}

/** 服务器同步消息 (join响应 / catchup响应) */
export interface SyncMessage {
	type: 'sync';
	docId: string;
	version: number;
	content: string;
	ops?: ServerOpRecord[]; // catchup时附带的操作历史
}

/** 服务器错误 */
export interface ErrorMessage {
	type: 'error';
	code: string;
	message: string;
}

/** 服务器端操作记录 */
export interface ServerOpRecord {
	version: number;
	clientId: string;
	ops: OpEntry[];
	timestamp: number;
}

export type ClientMessage = ClientOperation | JoinMessage | CatchupRequest | PingMessage;
export type ServerMessage = AckMessage | BroadcastOp | SyncMessage | ErrorMessage | PongMessage;
