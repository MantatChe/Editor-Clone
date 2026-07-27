// SPDX-License-Identifier: MIT

import { Emitter } from './emitter.js';

export interface ObservableSetOptions {
	silent?: boolean;
}

interface BindingState {
	target: Observable;
	targetProperty: string;
	transform: ((value: unknown) => unknown) | undefined;
	unsubscribe: () => void;
}

/**
 * Module-private store keyed by Observable instance. Keeps binding bookkeeping
 * off the public class so api-extractor doesn't expose `_addBinding` etc.
 */
const BINDINGS = new WeakMap<Observable, Map<string, BindingState>>();
const PROPERTIES = new WeakMap<Observable, Map<string, unknown>>();
const PROPAGATION_TOKENS = new WeakMap<Observable, Set<string>>();
const DECORATED = new WeakMap<Observable, Set<string>>();

function getProperties(obs: Observable): Map<string, unknown> {
	let map = PROPERTIES.get(obs);
	if (!map) {
		map = new Map();
		PROPERTIES.set(obs, map);
	}
	return map;
}

function getBindings(obs: Observable): Map<string, BindingState> {
	let map = BINDINGS.get(obs);
	if (!map) {
		map = new Map();
		BINDINGS.set(obs, map);
	}
	return map;
}

function getTokens(obs: Observable): Set<string> {
	let set = PROPAGATION_TOKENS.get(obs);
	if (!set) {
		set = new Set();
		PROPAGATION_TOKENS.set(obs, set);
	}
	return set;
}

function getDecorated(obs: Observable): Set<string> {
	let set = DECORATED.get(obs);
	if (!set) {
		set = new Set();
		DECORATED.set(obs, set);
	}
	return set;
}

export class ObservableBindingChain {
	constructor(
		private readonly _observable: Observable,
		private readonly _property: string,
	) {}

	to(target: Observable, name: string, transform?: (value: unknown) => unknown): void {
		const handler = (_info: unknown, newValue: unknown) => {
			applyBinding(this._observable, this._property, newValue);
		};
		target.on(`change:${name}`, handler);

		const state: BindingState = {
			target,
			targetProperty: name,
			transform,
			unsubscribe: () => target.off(`change:${name}`, handler),
		};
		const map = getBindings(this._observable);
		map.get(this._property)?.unsubscribe();
		map.set(this._property, state);

		const value = target.get(name);
		this._observable.set(this._property, transform ? transform(value) : value, { silent: true });
	}
}

function applyBinding(obs: Observable, property: string, rawValue: unknown): void {
	const binding = getBindings(obs).get(property);
	if (!binding) return;
	const tokens = getTokens(obs);
	const token = `${property}<-${binding.targetProperty}`;
	if (tokens.has(token)) return;
	tokens.add(token);
	try {
		const next = binding.transform ? binding.transform(rawValue) : rawValue;
		obs.set(property, next);
	} finally {
		tokens.delete(token);
	}
}

export class Observable extends Emitter {
	bind(name: string): ObservableBindingChain {
		return new ObservableBindingChain(this, name);
	}

	unbind(...names: string[]): void {
		const map = getBindings(this);
		const target = names.length === 0 ? [...map.keys()] : names;
		for (const name of target) {
			map.get(name)?.unsubscribe();
			map.delete(name);
		}
	}

	get(name: string): unknown {
		return getProperties(this).get(name);
	}

	set(name: string, value: unknown, options?: ObservableSetOptions): void;
	set(properties: Record<string, unknown>, options?: ObservableSetOptions): void;
	set(
		nameOrObject: string | Record<string, unknown>,
		valueOrOptions?: unknown,
		options?: ObservableSetOptions,
	): void {
		if (typeof nameOrObject === 'string') {
			this._setProperty(nameOrObject, valueOrOptions, options);
			return;
		}
		const opts = (valueOrOptions as ObservableSetOptions | undefined) ?? {};
		for (const [key, val] of Object.entries(nameOrObject)) {
			this._setProperty(key, val, opts);
		}
	}

	decorate(methodName: string): void {
		const decorated = getDecorated(this);
		if (decorated.has(methodName)) return;
		const original = (this as Record<string, unknown>)[methodName];
		if (typeof original !== 'function') return;
		decorated.add(methodName);
		(this as Record<string, unknown>)[methodName] = (...args: unknown[]) => {
			const info = this.fire(methodName, ...args);
			if (info.stopped) return undefined;
			return (original as (...a: unknown[]) => unknown).apply(this, args);
		};
	}

	private _setProperty(name: string, value: unknown, options: ObservableSetOptions | undefined): void {
		const props = getProperties(this);
		const oldValue = props.get(name);
		if (Object.is(oldValue, value)) return;
		if (!options?.silent) this.fire(`set:${name}`, name, value, oldValue);
		props.set(name, value);
		if (options?.silent) return;
		this.fire(`change:${name}`, value, oldValue);
		this.fire(`_isChange:${name}`, value, oldValue);
	}
}
