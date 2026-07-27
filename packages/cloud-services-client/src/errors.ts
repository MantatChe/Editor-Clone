// SPDX-License-Identifier: MIT

export class CloudServicesClientError extends Error {
	readonly code: string;
	readonly details: unknown;

	constructor(code: string, message: string, details?: unknown) {
		super(message);
		this.name = 'CloudServicesClientError';
		this.code = code;
		this.details = details;
	}
}
