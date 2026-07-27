// SPDX-License-Identifier: MIT

import { AiProviderError } from './errors.js';
import type { AiProvider, AiProviderRegistryEntry } from './types.js';

export class AiProviderRegistry implements Iterable<AiProviderRegistryEntry> {
	private readonly _entries = new Map<string, AiProviderRegistryEntry>();
	private _defaultId: string | null = null;

	register(entry: AiProviderRegistryEntry, options: { readonly default?: boolean } = {}): void {
		if (!entry.id.trim()) throw new AiProviderError('AI provider id must be non-empty', { code: 'ai-provider-id' });
		if (this._entries.has(entry.id)) {
			throw new AiProviderError(`AI provider already registered: ${entry.id}`, { code: 'ai-provider-duplicate' });
		}
		this._entries.set(entry.id, entry);
		if (options.default || this._defaultId === null) this._defaultId = entry.id;
	}

	unregister(id: string): boolean {
		const removed = this._entries.delete(id);
		if (this._defaultId === id) this._defaultId = this._entries.keys().next().value ?? null;
		return removed;
	}

	get(id?: string): AiProvider {
		const resolvedId = id ?? this._defaultId;
		if (!resolvedId)
			throw new AiProviderError('No AI provider has been registered', { code: 'ai-provider-missing' });
		const entry = this._entries.get(resolvedId);
		if (!entry) throw new AiProviderError(`Unknown AI provider: ${resolvedId}`, { code: 'ai-provider-missing' });
		return entry.provider;
	}

	getEntry(id: string): AiProviderRegistryEntry | undefined {
		return this._entries.get(id);
	}

	setDefault(id: string): void {
		if (!this._entries.has(id))
			throw new AiProviderError(`Unknown AI provider: ${id}`, { code: 'ai-provider-missing' });
		this._defaultId = id;
	}

	get defaultId(): string | null {
		return this._defaultId;
	}

	*[Symbol.iterator](): Iterator<AiProviderRegistryEntry> {
		yield* this._entries.values();
	}
}
