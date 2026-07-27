// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('LineHeightEditing', () => {
	it('allows a lineHeight attribute on block elements', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.checkAttribute(new model.Element('paragraph'), 'lineHeight')).toBe(true);
		expect(editor.model.schema.checkAttribute(new model.Element('heading2'), 'lineHeight')).toBe(true);
		expect(editor.model.schema.checkAttribute(new model.Element('codeBlock'), 'lineHeight')).toBe(true);
		await editor.destroy();
	});

	it('applies a line-height preset to the current paragraph and live view', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		editor.editing.forceRender();
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('lineHeight', { value: '1.5' });

		expect(paragraph.getAttribute('lineHeight')).toBe('1.5');
		expect(editor.commands.get('lineHeight')?.value).toBe('1.5');
		expect(editor.getData()).toBe('<p style="line-height:1.5">Hello</p>');
		const viewParagraph = editor.editing.conversion.mapper.toViewElement(paragraph);
		expect(viewParagraph?.getAttribute('style')).toBe('line-height:1.5');
		await editor.destroy();
	});

	it('removes the lineHeight attribute when selecting Default', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="line-height:1.5">Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.commands.get('lineHeight')?.refresh();

		editor.execute('lineHeight', { value: 'default' });

		expect(paragraph.hasAttribute('lineHeight')).toBe(false);
		expect(editor.getData()).toBe('<p>Hello</p>');
		await editor.destroy();
	});

	it('applies line-height to all selected sibling block elements', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p><h2>B</h2><pre><code>C</code></pre>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(2) as model.Element, 'end'),
				),
			);
		});

		editor.execute('lineHeight', { value: '2' });

		expect(editor.getData()).toBe(
			'<p style="line-height:2">A</p><h2 style="line-height:2">B</h2><pre style="line-height:2"><code class="language-plaintext">C</code></pre>',
		);
		await editor.destroy();
	});

	it('upcasts line-height style into the block attribute', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="color:red;line-height: 1.75;">A</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(paragraph.getAttribute('lineHeight')).toBe('1.75');
		expect(editor.getData()).toBe('<p style="line-height:1.75">A</p>');
		await editor.destroy();
	});

	it('uses configured presets and rejects values outside them', async () => {
		const editor = await TestEditor.create({
			lineHeight: {
				options: [
					{ value: '1.25', label: 'Tight' },
					{ value: '1.75', label: 'Loose' },
				],
			},
		});
		editor.setData('<p>A</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('lineHeight', { value: '1.75' });
		expect(editor.getData()).toBe('<p style="line-height:1.75">A</p>');

		editor.execute('lineHeight', { value: '2' });
		expect(editor.getData()).toBe('<p>A</p>');
		await editor.destroy();
	});

	it('registers a line-height dropdown bound to the command', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('lineHeight')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('lineHeight');
		dropdown.render();
		const select = dropdown.element?.querySelector('select[aria-label="Line height"]') as HTMLSelectElement | null;
		expect(select).toBeTruthy();
		expect([...select!.options].map(option => option.value)).toContain('1.5');
		await editor.destroy();
	});
});
