// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import { controller } from '@editor-clone/engine';
import Command from '../src/command.js';
import Plugin from '../src/plugin.js';
import { TestEditor } from './_helpers.js';

function activeListenerCount(emitter: object, event: string): number {
	type ListenerRecord = { removed: boolean };
	type EmitterInternals = { _listeners?: Map<string, ListenerRecord[]> };
	const list = (emitter as EmitterInternals)._listeners?.get(event);
	return list?.filter(entry => !entry.removed).length ?? 0;
}

function keyEvent(key: string, ctrlKey = true, extra: Partial<KeyboardEventInit> = {}): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, ...extra });
}

class MutatingCommand extends Command {
	executed = false;

	override execute(): void {
		this.executed = true;
		this.editor?.model.change(() => {});
	}
}

class ModelAwareCommand extends Command {
	protected override _checkEnabled(): boolean {
		const root = this.editor?.model.getRoot('main');
		return (root?.childCount ?? 0) > 0;
	}
}

describe('P0-S09 r2 regressions', () => {
	it('audit arch B1: disabled command execute does not mutate model', async () => {
		const editor = await TestEditor.create();
		const command = new MutatingCommand();
		editor.addCommand('mutate', command);
		command.forceDisabled('test');

		const beforeVersion = editor.model.version;
		editor.execute('mutate');

		expect(command.executed).toBe(false);
		expect(editor.model.version).toBe(beforeVersion);
		await editor.destroy();
	});

	it('audit arch B2: plugin init failure rolls back and destroy is idempotent', async () => {
		let earlyInit = 0;
		let earlyDestroy = 0;

		class Early extends Plugin {
			static override readonly pluginName = 'Early';
			override init(): void {
				earlyInit++;
				this.listenTo(this.editor.model, 'change:data', () => {});
			}
			override destroy(): void {
				earlyDestroy++;
				super.destroy();
			}
		}

		class Failing extends Plugin {
			static override readonly pluginName = 'Failing';
			static override readonly requires = [Early];
			override init(): void {
				throw new Error('init failed');
			}
		}

		const editor = new TestEditor({ plugins: [Failing] });
		await expect(editor._bootstrap([Failing])).rejects.toThrow('init failed');

		expect(editor.isReady).toBe(false);
		expect(earlyInit).toBe(1);
		expect(earlyDestroy).toBe(1);
		expect(activeListenerCount(editor.model, 'change:data')).toBe(0);
		await editor.destroy();
		await editor.destroy();
	});

	it('audit perf P1: coalesced refresh runs once per microtask batch', async () => {
		const editor = await TestEditor.create();
		const command = new ModelAwareCommand();
		let refreshCalls = 0;
		const originalRefresh = command.refresh.bind(command);
		command.refresh = () => {
			refreshCalls++;
			originalRefresh();
		};
		editor.addCommand('aware', command);
		refreshCalls = 0;

		for (let i = 0; i < 5; i++) {
			editor.model.change(() => {});
		}
		for (let i = 0; i < 5; i++) {
			editor.model.selection.fire('change:range');
		}

		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(refreshCalls).toBe(1);
		await editor.destroy();
	});

	it('audit arch M1: config.set after init throws', async () => {
		const editor = await TestEditor.create();
		expect(editor.config.isFrozen).toBe(true);
		expect(() => editor.config.set('toolbar', { items: [] })).toThrow(EditorCloneError);
		await editor.destroy();
	});

	it('audit a11y M1: keystroke short-circuits during IME composition', async () => {
		const editor = await TestEditor.create();
		const command = new MutatingCommand();
		editor.addCommand('bold', command);
		editor.keystrokes.set('Ctrl+B', { commandName: 'bold' });

		const composing = keyEvent('b', true, { isComposing: true });
		expect(editor.keystrokes.press(composing)).toBe(false);
		expect(command.executed).toBe(false);

		const imeKey = keyEvent('Process', false);
		Object.defineProperty(imeKey, 'keyCode', { value: 229 });
		expect(editor.keystrokes.press(imeKey)).toBe(false);
		expect(command.executed).toBe(false);
		await editor.destroy();
	});

	it('audit a11y M2: execute throws during IME composition', async () => {
		const editor = await TestEditor.create();
		const command = new MutatingCommand();
		editor.addCommand('mutate', command);
		editor.editing.view._setComposing(true);

		expect(() => editor.execute('mutate')).toThrow(controller.CompositionGuardError);
		expect(command.executed).toBe(false);

		editor.editing.view._setComposing(false);
		await editor.destroy();
	});

	it('audit a11y M5: destroy during composition tears down cleanly', async () => {
		const editor = await TestEditor.create();
		editor.editing.view._setComposing(true);
		await editor.destroy();
		await editor.destroy();
		expect(editor.isReady).toBe(false);
		expect(activeListenerCount(editor.model, 'change:data')).toBe(0);
	});

	it('audit perf M1: keystroke dispatch finds target among 100 bindings', async () => {
		const editor = await TestEditor.create();
		let hit = false;
		for (let i = 0; i < 99; i++) {
			editor.keystrokes.set(`Ctrl+Shift+${String.fromCharCode(65 + (i % 26))}`, vi.fn());
		}
		editor.keystrokes.set('Ctrl+B', () => {
			hit = true;
		});

		expect(editor.keystrokes.press(keyEvent('b'))).toBe(true);
		expect(hit).toBe(true);
		await editor.destroy();
	});

	it('audit arch M2: destroy removes listeners from model and view', async () => {
		const pluginCtors = Array.from({ length: 5 }, (_, i) => {
			const name = `Listener${i}`;
			return class extends Plugin {
				static override readonly pluginName = name;
				override init(): void {
					this.listenTo(this.editor.model, 'change:data', () => {});
					this.listenTo(this.editor.editing.view, 'change:isComposing', () => {});
				}
			};
		});

		class CommandPlugin extends Plugin {
			static override readonly pluginName = 'CommandPlugin';
			override init(): void {
				for (let i = 0; i < 5; i++) {
					const cmd = new (class extends Command {
						override execute(): void {}
					})();
					cmd.listenTo(this.editor.model, 'change:data', () => {});
					this.editor.addCommand(`cmd${i}`, cmd);
				}
			}
		}

		const editor = await TestEditor.create({ plugins: [...pluginCtors, CommandPlugin] });

		expect(activeListenerCount(editor.model, 'change:data')).toBeGreaterThan(0);
		expect(activeListenerCount(editor.editing.view, 'change:isComposing')).toBeGreaterThan(0);

		await editor.destroy();

		expect(activeListenerCount(editor.model, 'change:data')).toBe(0);
		expect(activeListenerCount(editor.model.selection, 'change:range')).toBe(0);
		expect(activeListenerCount(editor.editing.view, 'change:isComposing')).toBe(0);
	});

	it('audit a11y M3: higher-priority keystroke binding wins', async () => {
		const editor = await TestEditor.create();
		const order: string[] = [];

		editor.keystrokes.set('Ctrl+B', () => {
			order.push('low');
		});
		editor.keystrokes.set(
			'Ctrl+B',
			() => {
				order.push('high');
			},
			{ priority: 'high' },
		);

		editor.keystrokes.press(keyEvent('b'));
		expect(order).toEqual(['high']);
		await editor.destroy();
	});

	it('audit arch M5: duplicate command registration throws', async () => {
		const editor = await TestEditor.create();
		editor.addCommand('dup', new MutatingCommand());
		expect(() => editor.addCommand('dup', new MutatingCommand())).toThrow(EditorCloneError);
		await editor.destroy();
	});

	it('audit a11y M6: plugin base destroy detaches listeners', async () => {
		class ListeningPlugin extends Plugin {
			static override readonly pluginName = 'Listening';
			override init(): void {
				this.listenTo(this.editor.model, 'change:data', () => {});
			}
		}

		const editor = await TestEditor.create({ plugins: [ListeningPlugin] });
		const plugin = editor.plugins.get('Listening')!;
		const before = activeListenerCount(editor.model, 'change:data');
		plugin.destroy();
		const after = activeListenerCount(editor.model, 'change:data');
		expect(after).toBe(before - 1);
		await editor.destroy();
	});
});
