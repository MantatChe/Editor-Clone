// SPDX-License-Identifier: MIT

export class CollaborationServerError extends Error {
	readonly code: string;
	readonly retryable: boolean;
	readonly details: unknown;

	constructor(code: string, message: string, options: { retryable?: boolean; details?: unknown } = {}) {
		super(message);
		this.name = 'CollaborationServerError';
		this.code = code;
		this.retryable = options.retryable ?? false;
		this.details = options.details;
	}
}

export function toCollaborationServerError(error: unknown): CollaborationServerError {
	if (error instanceof CollaborationServerError) return error;
	return new CollaborationServerError(
		'server-error',
		error instanceof Error ? error.message : 'Unknown server error',
		{
			retryable: false,
			details: error,
		},
	);
}
