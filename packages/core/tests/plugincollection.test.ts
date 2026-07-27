// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import Plugin from '../src/plugin.js';
import PluginCollection from '../src/plugincollection.js';
import Editor, { type EditorCreateConfig } from '../src/editor.js';

class StubEditor extends Editor {
	static async create(): Promise<StubEditor> {
		const editor = new StubEditor();
		await editor._bootstrap([]);
		return editor;
	}

	static async createWithConfig(config: EditorCreateConfig): Promise<StubEditor> {
		const editor = new StubEditor(config);
		await editor._bootstrap();
		return editor;
	}
}

describe('PluginCollection', () => {
	it('orders dependencies before dependents', async () => {
		const order: string[] = [];

		class Base extends Plugin {
			static override readonly pluginName = 'Base';
			override init(): void {
				order.push('Base');
			}
		}

		class Middle extends Plugin {
			static override readonly pluginName = 'Middle';
			static override readonly requires = [Base];
			override init(): void {
				order.push('Middle');
			}
		}

		class Top extends Plugin {
			static override readonly pluginName = 'Top';
			static override readonly requires = [Middle];
			override init(): void {
				order.push('Top');
			}
		}

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await collection.init(editor, [Top]);
		expect(order).toEqual(['Base', 'Middle', 'Top']);
		await collection.destroy();
		await editor.destroy();
	});

	it('creates one instance when dependency is also requested', async () => {
		let instances = 0;

		class Shared extends Plugin {
			static override readonly pluginName = 'Shared';
			constructor(ed: Editor) {
				super(ed);
				instances++;
			}
		}

		class Consumer extends Plugin {
			static override readonly pluginName = 'Consumer';
			static override readonly requires = [Shared];
		}

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await collection.init(editor, [Shared, Consumer]);
		expect(instances).toBe(1);
		expect(collection.get(Shared)).toBe(collection.get('Shared'));
		expect(collection.has(Consumer)).toBe(true);
		await collection.destroy();
		await editor.destroy();
	});

	it('detects circular requires', async () => {
		class A extends Plugin {
			static override readonly pluginName = 'A';
			static override requires: Array<typeof Plugin> = [];
		}
		class B extends Plugin {
			static override readonly pluginName = 'B';
			static override requires: Array<typeof Plugin> = [];
		}
		A.requires = [B];
		B.requires = [A];

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await expect(collection.init(editor, [A])).rejects.toThrow(EditorCloneError);
		await editor.destroy();
	});

	it('rejects duplicate plugin names', async () => {
		class One extends Plugin {
			static override readonly pluginName = 'Dup';
		}
		class Two extends Plugin {
			static override readonly pluginName = 'Dup';
		}

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await expect(collection.init(editor, [One, Two])).rejects.toThrow(EditorCloneError);
		await editor.destroy();
	});

	it('row 15347 / reference-editor#18072: rejects editor classes included in the plugin list with an explicit error', async () => {
		class AccidentalEditor extends Editor {
			static async create(): Promise<AccidentalEditor> {
				const editor = new AccidentalEditor();
				await editor._bootstrap([]);
				return editor;
			}
		}

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await expect(collection.init(editor, [AccidentalEditor as unknown as typeof Plugin])).rejects.toMatchObject({
			id: 'core:editor-class-in-plugin-list',
			context: { ctor: 'AccidentalEditor' },
		});
		await editor.destroy();
	});

	it('destroy runs in reverse init order and is idempotent', async () => {
		const destroyed: string[] = [];

		class First extends Plugin {
			static override readonly pluginName = 'First';
			override destroy(): void {
				destroyed.push('First');
				super.destroy();
			}
		}

		class Second extends Plugin {
			static override readonly pluginName = 'Second';
			static override readonly requires = [First];
			override destroy(): void {
				destroyed.push('Second');
				super.destroy();
			}
		}

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await collection.init(editor, [Second]);
		await collection.destroy();
		await collection.destroy();
		expect(destroyed).toEqual(['Second', 'First']);
		await editor.destroy();
	});

	it('awaits each async init before starting dependent init', async () => {
		const order: string[] = [];

		class AsyncBase extends Plugin {
			static override readonly pluginName = 'AsyncBase';
			override async init(): Promise<void> {
				order.push('base:start');
				await Promise.resolve();
				order.push('base:end');
			}
		}

		class Dependent extends Plugin {
			static override readonly pluginName = 'Dependent';
			static override readonly requires = [AsyncBase];
			override init(): void {
				order.push('dependent:init');
			}
		}

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await collection.init(editor, [Dependent]);
		expect(order).toEqual(['base:start', 'base:end', 'dependent:init']);
		await collection.destroy();
		await editor.destroy();
	});

	it('row 7581 / reference-editor#6160: removePlugins omits runtime plugins by string name', async () => {
		let initialized = 0;

		class RuntimePlugin extends Plugin {
			static override readonly pluginName = 'RuntimePlugin';
			override init(): void {
				initialized++;
			}
		}

		const editor = await StubEditor.createWithConfig({
			plugins: [RuntimePlugin],
			removePlugins: ['RuntimePlugin'],
		});

		expect(initialized).toBe(0);
		expect(editor.plugins.has('RuntimePlugin')).toBe(false);
		await editor.destroy();
	});

	it('row 11150 / reference-editor#11336: soft requirements can target plugins reached through another requested plugin', async () => {
		const order: string[] = [];

		class PluginBPrime extends Plugin {
			static override readonly pluginName = 'PluginBPrime';
			override init(): void {
				order.push('PluginBPrime');
			}
		}

		class PluginB extends Plugin {
			static override readonly pluginName = 'PluginB';
			static override readonly requires = [PluginBPrime];
			override init(): void {
				order.push('PluginB');
			}
		}

		class PluginAPrime extends Plugin {
			static override readonly pluginName = 'PluginAPrime';
			static override readonly softRequires = [PluginBPrime];
			override init(): void {
				order.push('PluginAPrime');
			}
		}

		class PluginA extends Plugin {
			static override readonly pluginName = 'PluginA';
			static override readonly requires = [PluginAPrime];
			static override readonly softRequires = [PluginB];
			override init(): void {
				order.push('PluginA');
			}
		}

		const editor = await StubEditor.create();
		const collection = new PluginCollection();
		await collection.init(editor, [PluginA, PluginB]);

		expect(order.indexOf('PluginBPrime')).toBeLessThan(order.indexOf('PluginAPrime'));
		expect(order.indexOf('PluginB')).toBeLessThan(order.indexOf('PluginA'));
		expect(collection.has(PluginAPrime)).toBe(true);
		expect(collection.has(PluginBPrime)).toBe(true);
		await collection.destroy();
		await editor.destroy();
	});
});
