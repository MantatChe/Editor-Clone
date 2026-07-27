// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import Context from '../src/context.js';
import ContextPlugin from '../src/contextplugin.js';
import { TestEditor } from './_helpers.js';

describe('Context', () => {
	it('initializes context plugins once and shares them across editors', async () => {
		let initCount = 0;

		class SharedService extends ContextPlugin {
			static override readonly pluginName = 'SharedService';

			override init(): void {
				initCount++;
			}
		}

		const context = await Context.create({ plugins: [SharedService] });
		const plugin = context.plugins.get(SharedService)!;
		expect(initCount).toBe(1);
		expect(plugin).toBeDefined();

		const editorA = await TestEditor.create({ context });
		const editorB = await TestEditor.create({ context });
		expect(editorA.context).toBe(context);
		expect(editorB.context).toBe(context);
		expect(context.plugins.get(SharedService)).toBe(plugin);

		await editorA.destroy();
		await editorB.destroy();
		await context.destroy();
		await context.destroy();
	});

	it('orders context plugin dependencies', async () => {
		const order: string[] = [];

		class Base extends ContextPlugin {
			static override readonly pluginName = 'Base';
			override init(): void {
				order.push('Base');
			}
		}

		class Dependent extends ContextPlugin {
			static override readonly pluginName = 'Dependent';
			static override readonly requires = [Base];
			override init(): void {
				order.push('Dependent');
			}
		}

		const context = await Context.create({ plugins: [Dependent] });
		expect(order).toEqual(['Base', 'Dependent']);
		await context.destroy();
	});

	it('awaits each async context plugin init before starting dependent init', async () => {
		const order: string[] = [];

		class AsyncBase extends ContextPlugin {
			static override readonly pluginName = 'AsyncBase';
			override async init(): Promise<void> {
				order.push('base:start');
				await Promise.resolve();
				order.push('base:end');
			}
		}

		class Dependent extends ContextPlugin {
			static override readonly pluginName = 'Dependent';
			static override readonly requires = [AsyncBase];
			override init(): void {
				order.push('dependent:init');
			}
		}

		const context = await Context.create({ plugins: [Dependent] });
		expect(order).toEqual(['base:start', 'base:end', 'dependent:init']);
		await context.destroy();
	});

	it('freezes context config before ready', async () => {
		const context = await Context.create({ feature: { enabled: true } });

		expect(context.config.isFrozen).toBe(true);
		expect(context.config.get('feature.enabled')).toBe(true);
		expect(() => context.config.set('feature.enabled', false)).toThrow();

		await context.destroy();
	});

	it('fires destroy before listener teardown so shared services can unsubscribe', async () => {
		const context = await Context.create();
		let destroyCount = 0;
		context.on('destroy', () => {
			destroyCount++;
		});

		await context.destroy();
		await context.destroy();

		expect(destroyCount).toBe(1);
	});
});
