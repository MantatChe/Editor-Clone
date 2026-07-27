// SPDX-License-Identifier: MIT

import { ERROR_MAP } from './errormap.js';

export class EditorCloneError extends Error {
	readonly id: string;
	readonly context: object | undefined;

	constructor(id: string, context?: object) {
		const mappedMessage = ERROR_MAP[id];
		const message = mappedMessage ? `${id}: ${mappedMessage}` : id;
		super(message);
		this.name = 'EditorCloneError';
		this.id = id;
		this.context = context;
	}
}
