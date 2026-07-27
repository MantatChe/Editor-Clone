// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorWatchdog, type WatchdogEmitterLike, type WatchdogEditorLike } from '../src/index.js';

class TestEmitter implements WatchdogEmitterLike {
	private readonly _listeners = new Map<string, Set<(...args: unknown[]) => void>>();

	on(event: string, callback: (...args: unknown[]) => void): void {
		const listeners = this._listeners.get(event) ?? new Set();
		listeners.add(callback);
		this._listeners.set(event, listeners);
	}

	off(event: string, callback: (...args: unknown[]) => void): void {
		this._listeners.get(event)?.delete(callback);
	}

	fire(event: string, ...args: unknown[]): void {
		for (const callback of this._listeners.get(event) ?? []) callback(...args);
	}
}

class TestEditor implements WatchdogEditorLike {
	readonly model = new TestEmitter();
	data = '<p>initial</p>';
	destroyed = false;

	getData(): string {
		return this.data;
	}

	async destroy(): Promise<void> {
		this.model.fire('change:data');
		this.destroyed = true;
	}
}

function deferred<T>(): {
	readonly promise: Promise<T>;
	resolve(value: T): void;
	reject(error: unknown): void;
} {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

class CountingWatchdog extends EditorWatchdog<TestEditor> {
	saveCount = 0;

	protected override _save(editor: TestEditor): void {
		this.saveCount += 1;
		super._save(editor);
	}
}

describe('EditorWatchdog', () => {
	it('row 10656 / reference-editor#10643: does not save while the editor is being destroyed', async () => {
		const editor = new TestEditor();
		const watchdog = new CountingWatchdog(async () => editor);

		await watchdog.create();
		expect(watchdog.saveCount).toBe(1);

		editor.data = '<p>changed</p>';
		editor.model.fire('change:data');
		expect(watchdog.saveCount).toBe(2);
		expect(watchdog.lastSavedData?.data).toBe('<p>changed</p>');

		await watchdog.destroy();

		expect(editor.destroyed).toBe(true);
		expect(watchdog.saveCount).toBe(2);
		expect(watchdog.state).toBe('destroyed');
	});

	it('row 13356 / reference-editor#14624: can snapshot change operations instead of serializing editor content', async () => {
		const editor = new TestEditor();
		const watchdog = new CountingWatchdog(async () => editor);

		await watchdog.create();
		editor.data = '<p>stale if serialized</p>';
		editor.model.fire('change:data', { operations: [{ type: 'insert', path: [0, 0], text: 'A' }] });

		expect(watchdog.saveCount).toBe(1);
		expect(watchdog.lastSavedData?.data).toBe('<p>initial</p>');
		expect(watchdog.lastSavedOperations?.operations).toEqual([
			{ type: 'insert', path: [0, 0], text: 'A' },
		]);
		await watchdog.destroy();
	});

	it('row 14232 / reference-editor#15980: destroy during pending initialization tears down the late editor', async () => {
		const pending = deferred<TestEditor>();
		const editor = new TestEditor();
		const watchdog = new CountingWatchdog(() => pending.promise);

		const createPromise = watchdog.create();
		expect(watchdog.state).toBe('initializing');
		const destroyPromise = watchdog.destroy();
		expect(watchdog.state).toBe('destroying');

		pending.resolve(editor);

		await expect(createPromise).rejects.toThrow('watchdog:create-cancelled');
		await destroyPromise;
		expect(editor.destroyed).toBe(true);
		expect(watchdog.editor).toBeNull();
		expect(watchdog.state).toBe('destroyed');
		expect(watchdog.saveCount).toBe(0);
	});
});
