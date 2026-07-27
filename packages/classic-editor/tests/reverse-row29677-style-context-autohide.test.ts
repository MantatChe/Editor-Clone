import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Style } from '@editor-clone/style';
import { ClassicEditor, type ClassicEditorConfig } from '../src/index.js';

interface StyleFormatsCompatibilityConfig extends ClassicEditorConfig {
	readonly style_formats_autohide?: boolean;
	readonly style_formats?: ReadonlyArray<{
		readonly title: string;
		readonly selector: string;
		readonly classes: string;
	}>;
}

describe('reverse row 29677 / tinymce#9534 empty style formats context menu', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
	});

	it('does not open an empty Formats context menu when all configured styles target images', async () => {
		editor = await createEditor({
			style_formats_autohide: true,
			style_formats: [
				{
					title: 'Image border',
					selector: 'img',
					classes: 'image-border',
				},
			],
			contextmenu: 'style',
		});

		const event = openContextMenu(editor);
		const menu = document.querySelector<HTMLElement>('.ck-context-menu');

		expect(event.defaultPrevented).toBe(true);
		expect(menu).not.toBeNull();
		expect(menu?.hidden).toBe(true);
		expect(menu?.querySelectorAll('[role="menuitem"]:not([hidden])')).toHaveLength(0);
	});

	it('keeps the Style context action visible when a configured style applies to the paragraph', async () => {
		editor = await createEditor({
			style_formats_autohide: true,
			style_formats: [
				{
					title: 'Lead paragraph',
					selector: 'p',
					classes: 'lead',
				},
			],
			contextmenu: 'style',
		});

		const event = openContextMenu(editor);
		const menu = document.querySelector<HTMLElement>('.ck-context-menu');

		expect(event.defaultPrevented).toBe(true);
		expect(menu?.hidden).toBe(false);
		expect(menu?.querySelectorAll('[role="menuitem"]:not([hidden])')).toHaveLength(1);
	});
});

async function createEditor(config: StyleFormatsCompatibilityConfig): Promise<ClassicEditor> {
	const source = document.createElement('div');
	source.innerHTML = '<p>Right click me</p>';
	document.body.append(source);
	return ClassicEditor.create(source, {
		plugins: [Paragraph, Style],
		toolbar: { items: [] },
		...config,
	} as ClassicEditorConfig);
}

function openContextMenu(editor: ClassicEditor): MouseEvent {
	const event = new MouseEvent('contextmenu', {
		bubbles: true,
		cancelable: true,
		clientX: 40,
		clientY: 60,
	});
	editor.ui.view.editableView.element!.dispatchEvent(event);
	return event;
}
