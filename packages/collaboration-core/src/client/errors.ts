// SPDX-License-Identifier: MIT

export class CollaborationProtocolError extends Error {
	readonly reason: string;
	readonly path: string;
	readonly value: unknown;

	constructor(reason: string, path: string, value?: unknown) {
		super(`Invalid collaboration message: ${reason} at ${path}`);
		this.name = 'CollaborationProtocolError';
		this.reason = reason;
		this.path = path;
		this.value = value;
	}
}
