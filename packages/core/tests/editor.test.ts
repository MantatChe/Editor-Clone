// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import { describe, expect, it } from 'vitest';
import Command from '../src/command.js';
import Plugin from '../src/plugin.js';
import { TestEditor } from './_helpers.js';

class CountingCommand extends Command {
	refreshCount = 0;

	override refresh(): void {
		this.refreshCount++;
		super.refresh();
	}

	override execute(): void {}
}

describe('Editor lifecycle', () => {
	it('init/destroy roundtrip with no plugins', async () => {
		const editor = await TestEditor.create();
		expect(editor.isReady).toBe(true);
		expect(editor.model.getRoot('main')).not.toBeNull();
		expect(editor.data).toBeDefined();
		expect(editor.editing).toBeDefined();

		await editor.destroy();
		await editor.destroy();
		expect(editor.isReady).toBe(false);
	});

	it('fires ready after plugins init and afterInit', async () => {
		const order: string[] = [];

		class Alpha extends Plugin {
			static override readonly pluginName = 'Alpha';
			override init(): void {
				order.push('init:Alpha');
			}
			override afterInit(): void {
				order.push('afterInit:Alpha');
			}
		}

		class Beta extends Plugin {
			static override readonly pluginName = 'Beta';
			static override readonly requires = [Alpha];
			override init(): void {
				order.push('init:Beta');
			}
			override afterInit(): void {
				order.push('afterInit:Beta');
			}
		}

		const editor = await TestEditor.create({ plugins: [Beta] });
		expect(order).toEqual(['init:Alpha', 'init:Beta', 'afterInit:Alpha', 'afterInit:Beta']);
		await editor.destroy();
	});

	it('setData/getData roundtrip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello</p>');
		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('row 13488 / reference-editor#14838: appendData adds parsed data without replacing existing content', async () => {
		const editor = await TestEditor.create();
		const editorWithAppend = editor as TestEditor & { appendData?: (data: string) => void };

		editor.setData('<p>One</p>');
		expect(typeof editorWithAppend.appendData).toBe('function');

		editorWithAppend.appendData!('<p>Two</p><p>Three</p>');

		expect(editor.getData()).toBe('<p>One</p><p>Two</p><p>Three</p>');
		await editor.destroy();
	});

	it('row 12894 / reference-editor#13906: accepts licenseKey in editor config and keeps it readable', async () => {
		const editor = await TestEditor.create({ licenseKey: 'GPL' });

		expect(editor.config.get('licenseKey')).toBe('GPL');
		await editor.destroy();
	});

	it('row 11521 / reference-editor#11832: can retain block newlines when serializing data', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>one</p><p>two</p><p>three</p>');

		expect(editor.getData()).toBe('<p>one</p><p>two</p><p>three</p>');
		expect(editor.getData({ retainNewlines: true })).toBe('<p>one</p>\n<p>two</p>\n<p>three</p>');

		await editor.destroy();
	});

	it('row 11399 / reference-editor#11683: exposes lock-based read-only mode methods', async () => {
		const editor = await TestEditor.create();
		const editorWithLocks = editor as typeof editor & {
			enableReadOnlyMode(lockId: string): void;
			disableReadOnlyMode(lockId: string): void;
		};

		expect(typeof editorWithLocks.enableReadOnlyMode).toBe('function');
		expect(typeof editorWithLocks.disableReadOnlyMode).toBe('function');

		editorWithLocks.enableReadOnlyMode('row-11399-a');
		editorWithLocks.enableReadOnlyMode('row-11399-b');
		expect(editor.isReadOnly).toBe(true);

		editorWithLocks.disableReadOnlyMode('row-11399-a');
		expect(editor.isReadOnly).toBe(true);

		editorWithLocks.disableReadOnlyMode('row-11399-b');
		expect(editor.isReadOnly).toBe(false);

		await editor.destroy();
	});

	it('row 12455 / reference-editor#13153: disableReadOnlyMode remains available after data changes', async () => {
		const editor = await TestEditor.create();

		editor.enableReadOnlyMode('react-disabled-prop');
		editor.setData('<p>Changed data</p>');

		expect(typeof editor.disableReadOnlyMode).toBe('function');
		expect(() => editor.disableReadOnlyMode('react-disabled-prop')).not.toThrow();
		expect(editor.isReadOnly).toBe(false);
		await editor.destroy();
	});

	it('coalesces command refreshes to one microtask per model burst', async () => {
		const editor = await TestEditor.create();
		const command = new CountingCommand();
		editor.addCommand('count', command);
		expect(command.refreshCount).toBe(1);

		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, root);
			writer.insertText('x', {}, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 1));
			writer.setSelectionAttribute('bold', true);
		});

		await Promise.resolve();
		expect(command.refreshCount).toBe(2);
		await editor.destroy();
	});

	it('defers command refresh from typing selection changes in large documents', async () => {
		const editor = await TestEditor.create();
		const command = new CountingCommand();
		editor.addCommand('count', command);

		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			for (let i = 0; i < 101; i += 1) {
				const paragraph = writer.createElement('paragraph');
				writer.append(paragraph, root);
				writer.insertText(String(i), {}, paragraph, 0);
			}
		});
		await new Promise(resolve => setTimeout(resolve, 0));
		command.refreshCount = 0;

		editor.model.change(
			writer => {
				const root = editor.model.getRoot('main')!;
				const paragraph = root.getChild(100)!;
				writer.insertText('x', {}, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			},
			{ undoGroup: 'typing', inputText: 'x' },
		);

		await Promise.resolve();
		expect(command.refreshCount).toBe(0);

		await new Promise(resolve => setTimeout(resolve, 0));
		expect(command.refreshCount).toBe(1);
		await editor.destroy();
	});

	it('row 13747 / reference-editor#15233: defers command refresh when typing into one inline-heavy paragraph', async () => {
		const editor = await TestEditor.create();
		const command = new CountingCommand();
		editor.addCommand('count', command);

		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, root);
			for (let i = 0; i < 120; i += 1) {
				writer.insertText('x', { inlinePart: String(i) }, paragraph, 'end');
			}
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		await new Promise(resolve => setTimeout(resolve, 0));
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		expect(paragraph.childCount).toBeGreaterThan(100);
		command.refreshCount = 0;

		editor.model.change(
			writer => {
				writer.insertText('y', { inlinePart: 'typed' }, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			},
			{ undoGroup: 'typing', inputText: 'y' },
		);

		await Promise.resolve();
		expect(command.refreshCount).toBe(0);

		await new Promise(resolve => setTimeout(resolve, 0));
		expect(command.refreshCount).toBe(1);
		await editor.destroy();
	});

	it('reports a stable destroyed-editor error for public operations after destroy', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		editor.addCommand('noop', new CountingCommand());
		await editor.destroy();
		expect([...editor.commands]).toHaveLength(0);

		for (const operation of [
			() => editor.getData(),
			() => editor.setData('<p>x</p>'),
			() => (editor as TestEditor & { appendData?: (data: string) => void }).appendData?.('<p>x</p>'),
			() => editor.execute('noop'),
			() => editor.addCommand('later', new CountingCommand()),
		]) {
			expect(operation).toThrow(EditorCloneError);
			try {
				operation();
			} catch (error) {
				expect((error as EditorCloneError).id).toBe('core:editor-destroyed');
				continue;
			}
			throw new Error('expected destroyed editor operation to throw');
		}
	});
});
