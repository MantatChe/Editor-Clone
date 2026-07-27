// SPDX-License-Identifier: MIT

export class AwarenessProtocolError extends Error {
	readonly reason: string;
	readonly path: string;
	readonly value: unknown;

	constructor(reason: string, path: string, value?: unknown) {
		super(`Invalid awareness message: ${reason} at ${path}`);
		this.name = 'AwarenessProtocolError';
		this.reason = reason;
		this.path = path;
		this.value = value;
	}
}
