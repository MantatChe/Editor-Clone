// SPDX-License-Identifier: MIT

export class AiProviderError extends Error {
	readonly code: string;
	readonly status?: number;
	readonly details?: unknown;

	constructor(
		message: string,
		options: { readonly code?: string; readonly status?: number; readonly details?: unknown } = {},
	) {
		super(message);
		this.name = 'AiProviderError';
		this.code = options.code ?? 'ai-provider-error';
		this.status = options.status;
		this.details = options.details;
	}
}

export class AiRateLimitError extends AiProviderError {
	constructor(message = 'AI provider rate limit exceeded', details?: unknown) {
		super(message, { code: 'ai-rate-limit', details });
		this.name = 'AiRateLimitError';
	}
}

export class AiAbortError extends AiProviderError {
	constructor(message = 'AI generation aborted') {
		super(message, { code: 'ai-abort' });
		this.name = 'AiAbortError';
	}
}
