// SPDX-License-Identifier: MIT

import { AiAbortError, AiRateLimitError } from './errors.js';
import type { AiGenerateContext, AiGenerateOutcome, AiRateLimiter, MaybePromise } from './types.js';

export interface RateLimitHookOptions {
	readonly beforeGenerate?: (context: AiGenerateContext) => MaybePromise<void>;
	readonly afterGenerate?: (context: AiGenerateContext, outcome: AiGenerateOutcome) => MaybePromise<void>;
	readonly onError?: (context: AiGenerateContext, error: unknown) => MaybePromise<void>;
}

export function createRateLimitHook(options: RateLimitHookOptions): AiRateLimiter {
	return {
		beforeGenerate: options.beforeGenerate ?? (() => undefined),
		afterGenerate: options.afterGenerate,
		onError: options.onError,
	};
}

export interface TokenBucketRateLimiterOptions {
	readonly capacity: number;
	readonly refillAmount?: number;
	readonly refillIntervalMs: number;
	readonly maxWaitMs?: number;
	readonly now?: () => number;
}

interface BucketState {
	tokens: number;
	updatedAt: number;
}

export class TokenBucketRateLimiter implements AiRateLimiter {
	private readonly _capacity: number;
	private readonly _refillAmount: number;
	private readonly _refillIntervalMs: number;
	private readonly _maxWaitMs: number;
	private readonly _now: () => number;
	private readonly _buckets = new Map<string, BucketState>();

	constructor(options: TokenBucketRateLimiterOptions) {
		if (!Number.isFinite(options.capacity) || options.capacity <= 0) throw new Error('capacity must be positive');
		if (!Number.isFinite(options.refillIntervalMs) || options.refillIntervalMs <= 0) {
			throw new Error('refillIntervalMs must be positive');
		}
		this._capacity = Math.floor(options.capacity);
		this._refillAmount = Math.max(1, Math.floor(options.refillAmount ?? 1));
		this._refillIntervalMs = Math.floor(options.refillIntervalMs);
		this._maxWaitMs = Math.max(0, Math.floor(options.maxWaitMs ?? 30_000));
		this._now = options.now ?? (() => Date.now());
	}

	async beforeGenerate(context: AiGenerateContext): Promise<void> {
		const deadline = this._now() + this._maxWaitMs;
		while (true) {
			throwIfAborted(context);
			const waitMs = this._tryTake(context.rateLimitKey);
			if (waitMs === 0) return;
			if (this._now() + waitMs > deadline) {
				throw new AiRateLimitError('AI provider rate limit wait time exceeded', {
					key: context.rateLimitKey,
					maxWaitMs: this._maxWaitMs,
				});
			}
			await wait(waitMs, context.options.signal);
		}
	}

	private _tryTake(key: string): number {
		const now = this._now();
		const bucket = this._buckets.get(key) ?? { tokens: this._capacity, updatedAt: now };
		const elapsedIntervals = Math.floor((now - bucket.updatedAt) / this._refillIntervalMs);
		if (elapsedIntervals > 0) {
			bucket.tokens = Math.min(this._capacity, bucket.tokens + elapsedIntervals * this._refillAmount);
			bucket.updatedAt += elapsedIntervals * this._refillIntervalMs;
		}
		if (bucket.tokens > 0) {
			bucket.tokens -= 1;
			this._buckets.set(key, bucket);
			return 0;
		}
		this._buckets.set(key, bucket);
		return Math.max(1, bucket.updatedAt + this._refillIntervalMs - now);
	}
}

function throwIfAborted(context: AiGenerateContext): void {
	if (context.options.signal?.aborted) throw new AiAbortError();
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
	if (signal?.aborted) return Promise.reject(new AiAbortError());
	return new Promise((resolve, reject) => {
		const timer = setTimeout(cleanResolve, ms);
		const onAbort = (): void => {
			clearTimeout(timer);
			signal?.removeEventListener('abort', onAbort);
			reject(new AiAbortError());
		};
		function cleanResolve(): void {
			signal?.removeEventListener('abort', onAbort);
			resolve();
		}
		signal?.addEventListener('abort', onAbort, { once: true });
	});
}
