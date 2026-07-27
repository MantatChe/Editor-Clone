// SPDX-License-Identifier: MIT

import type { RealtimeLatencyStats } from './types.js';

const DEFAULT_LATENCY_BUDGET_MS = 100;
const DEFAULT_WINDOW_SIZE = 256;

export class RealtimeLatencyWindow {
	readonly budgetMs: number;
	private readonly _maxSamples: number;
	private readonly _samples: number[] = [];

	constructor(options: { readonly budgetMs?: number; readonly maxSamples?: number } = {}) {
		this.budgetMs = options.budgetMs ?? DEFAULT_LATENCY_BUDGET_MS;
		this._maxSamples = options.maxSamples ?? DEFAULT_WINDOW_SIZE;
	}

	record(latencyMs: number): RealtimeLatencyStats {
		if (!Number.isFinite(latencyMs) || latencyMs < 0) {
			throw new Error('RealtimeLatencyWindow.record: latency must be a non-negative finite number');
		}
		this._samples.push(latencyMs);
		while (this._samples.length > this._maxSamples) this._samples.shift();
		return this.getStats();
	}

	clear(): void {
		this._samples.length = 0;
	}

	getStats(): RealtimeLatencyStats {
		const latestMs = this._samples.at(-1) ?? null;
		const p95Ms = percentile(this._samples, 0.95);
		return {
			count: this._samples.length,
			latestMs,
			p95Ms,
			budgetMs: this.budgetMs,
			withinBudget: p95Ms === null || p95Ms <= this.budgetMs,
		};
	}
}

function percentile(samples: readonly number[], p: number): number | null {
	if (samples.length === 0) return null;
	const sorted = [...samples].sort((a, b) => a - b);
	const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1);
	return sorted[index]!;
}
