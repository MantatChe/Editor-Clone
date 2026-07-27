// SPDX-License-Identifier: MIT
// 文档状态存储 -- 内存中的文档和操作历史

import type { OpEntry, ServerOpRecord } from './types.js';
import { applyOps } from './ot-engine.js';

export class DocumentStore {
	private _content: string;
	private _version: number;
	private readonly _history: ServerOpRecord[] = [];
	private readonly _maxHistory: number;

	constructor(initialContent = '', maxHistory = 10000) {
		this._content = initialContent;
		this._version = 0;
		this._maxHistory = maxHistory;
	}

	get content(): string {
		return this._content;
	}

	get version(): number {
		return this._version;
	}

	get history(): readonly ServerOpRecord[] {
		return this._history;
	}

	/**
	 * 应用一组操作到文档，生成新版本。
	 * 返回新的版本号。
	 */
	applyOps(clientId: string, ops: OpEntry[]): number {
		this._content = applyOps(this._content, ops);
		this._version++;

		const record: ServerOpRecord = {
			version: this._version,
			clientId,
			ops: ops.map(op => ({ ...op })),
			timestamp: Date.now(),
		};
		this._history.push(record);

		// 限制历史长度
		if (this._history.length > this._maxHistory) {
			this._history.splice(0, this._history.length - this._maxHistory);
		}

		return this._version;
	}

	/**
	 * 获取从指定版本到当前版本的操作历史（用于catchup）。
	 */
	getHistorySince(fromVersion: number): ServerOpRecord[] {
		return this._history.filter(r => r.version > fromVersion);
	}

	/**
	 * 检查版本是否在历史范围内（能否catchup）。
	 */
	canCatchup(fromVersion: number): boolean {
		if (fromVersion >= this._version) return true;
		if (this._history.length === 0) return fromVersion >= this._version;
		const oldest = this._history[0]!.version;
		return fromVersion >= oldest - 1;
	}
}
