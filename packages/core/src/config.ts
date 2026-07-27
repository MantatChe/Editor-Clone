// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';

const UNSAFE_CONFIG_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Nested editor configuration with deep-merge defaults and a frozen runtime view.
 *
 * `define()` seeds defaults; `set()` deep-merges overrides. Values returned from
 * `get()` are deep-cloned and deep-frozen so callers cannot mutate internal state.
 *
 * After `freeze()`, subsequent `set()` calls throw and the top-level `get()`
 * snapshot is memoized for reuse.
 *
 * @see https://html.spec.whatwg.org/multipage/common-dom-interfaces.html#reflecting-content-attributes-in-idl-attributes
 */
export default class Config {
	private _defaults: Record<string, unknown> = {};
	private _values: Record<string, unknown> = {};
	private _frozen = false;
	private _frozenSnapshot: unknown | null = null;

	/**
	 * Register default configuration values (deep-merged on every `set()`).
	 */
	define(defaults: Record<string, unknown>): void {
		this._assertMutable();
		mergeInto(this._defaults, defaults, true);
		mergeInto(this._values, defaults, false);
		this._frozenSnapshot = null;
	}

	/**
	 * Read a dotted path (e.g. `'toolbar.items'`) or top-level key.
	 * Returns a deep-frozen clone of the stored value.
	 */
	get(path?: string): unknown {
		if (path === undefined || path === '') {
			if (this._frozen && this._frozenSnapshot !== null) {
				return this._frozenSnapshot;
			}
			const snapshot = deepFreeze(deepClone(this._values));
			if (this._frozen) {
				this._frozenSnapshot = snapshot;
			}
			return snapshot;
		}
		const value = getByPath(this._values, path);
		return value === undefined ? undefined : deepFreeze(deepClone(value));
	}

	/**
	 * Set a dotted path or merge a plain object at the top level.
	 */
	set(path: string | Record<string, unknown>, value?: unknown): void {
		this._assertMutable();
		if (typeof path === 'object') {
			this._values = deepMerge(this._values, path);
			this._frozenSnapshot = null;
			return;
		}
		setByPath(this._values, path, value);
		this._frozenSnapshot = null;
	}

	/**
	 * Lock configuration after editor bootstrap. Subsequent `set()` throws.
	 */
	freeze(): void {
		this._frozen = true;
	}

	get isFrozen(): boolean {
		return this._frozen;
	}

	private _assertMutable(): void {
		if (this._frozen) {
			throw new EditorCloneError('core:config-frozen');
		}
	}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

function deepClone<T>(value: T): T {
	if (Array.isArray(value)) {
		return value.map(item => deepClone(item)) as T;
	}
	if (isPlainObject(value)) {
		assertPlainConfigObject(value);
		const out = createRecord();
		for (const [key, val] of Object.entries(value)) {
			assertSafeConfigKey(key);
			out[key] = deepClone(val);
		}
		return out as T;
	}
	return value;
}

function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
	assertPlainConfigObject(source);
	const result = createRecord();
	for (const [key, value] of Object.entries(target)) {
		assertSafeConfigKey(key);
		result[key] = deepClone(value);
	}
	for (const [key, value] of Object.entries(source)) {
		assertSafeConfigKey(key);
		const existing = getOwn(result, key);
		if (isPlainObject(existing) && isPlainObject(value)) {
			result[key] = deepMerge(existing, value);
		} else {
			result[key] = deepClone(value);
		}
	}
	return result;
}

function mergeInto(target: Record<string, unknown>, source: Record<string, unknown>, overwrite: boolean): void {
	assertPlainConfigObject(source);
	for (const [key, value] of Object.entries(source)) {
		assertSafeConfigKey(key);
		const hasExisting = Object.prototype.hasOwnProperty.call(target, key);
		const existing = hasExisting ? target[key] : undefined;
		if (isPlainObject(existing) && isPlainObject(value)) {
			mergeInto(existing, value, overwrite);
		} else if (overwrite || !hasExisting) {
			target[key] = deepClone(value);
		}
	}
}

function deepFreeze<T>(value: T): T {
	if (Array.isArray(value)) {
		for (const item of value) deepFreeze(item);
		return Object.freeze(value);
	}
	if (isPlainObject(value)) {
		assertPlainConfigObject(value);
		for (const val of Object.values(value)) deepFreeze(val);
		return Object.freeze(value);
	}
	return value;
}

function getByPath(root: Record<string, unknown>, path: string): unknown {
	const parts = path.split('.');
	assertSafeConfigPath(parts, path);
	let current: unknown = root;
	for (const part of parts) {
		if (!isPlainObject(current)) return undefined;
		current = getOwn(current, part);
	}
	return current;
}

function setByPath(root: Record<string, unknown>, path: string, value: unknown): void {
	const parts = path.split('.');
	assertSafeConfigPath(parts, path);
	let current = root;
	for (let i = 0; i < parts.length - 1; i++) {
		const part = parts[i]!;
		const next = getOwn(current, part);
		if (!isPlainObject(next)) {
			const created = createRecord();
			current[part] = created;
			current = created;
		} else {
			current = next;
		}
	}
	current[parts[parts.length - 1]!] = deepClone(value);
}

function createRecord(): Record<string, unknown> {
	return Object.create(null) as Record<string, unknown>;
}

function getOwn(root: Record<string, unknown>, key: string): unknown {
	return Object.prototype.hasOwnProperty.call(root, key) ? root[key] : undefined;
}

function assertPlainConfigObject(value: Record<string, unknown>): void {
	if (!isPlainObject(value)) {
		throw new EditorCloneError('core:config-unsafe-key', { reason: 'non-plain-object' });
	}
	for (const key of Object.keys(value)) {
		assertSafeConfigKey(key);
		const child = value[key];
		if (isPlainObject(child)) assertPlainConfigObject(child);
	}
}

function assertSafeConfigPath(parts: string[], path: string): void {
	for (const part of parts) {
		assertSafeConfigKey(part, path);
	}
}

function assertSafeConfigKey(key: string, path?: string): void {
	if (key.length === 0 || UNSAFE_CONFIG_KEYS.has(key)) {
		throw new EditorCloneError('core:config-unsafe-key', { key, path });
	}
}
