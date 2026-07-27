// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { BoldEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { ImageEditing } from '../../image/src/index.js';
import { List } from '../../list/src/index.js';
import { Table } from '../../table/src/index.js';

const FIXTURE_DIR = resolve(import.meta.dirname, '../../../tests/fixtures/dragdrop/external-html/basic-inline');

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, BoldEditing, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function readFixture(name: string): string {
	return readFileSync(resolve(FIXTURE_DIR, name), 'utf8').trim();
}

function createDropEvent(
	html: string,
	files: File[] = [],
	options: {
		readonly text?: string;
		readonly target?: EventTarget | null;
		readonly clientY?: number;
		readonly data?: Readonly<Record<string, string>>;
	} = {},
): DragEvent {
	const store = new Map<string, string>();
	if (html) store.set('text/html', html);
	if (options.text) store.set('text/plain', options.text);
	for (const [type, value] of Object.entries(options.data ?? {})) {
		store.set(type, value);
	}
	const types = [...store.keys()];
	return {
		preventDefault: vi.fn(),
		target: options.target ?? null,
		clientY: options.clientY ?? 0,
		dataTransfer: {
			getData: (type: string) => store.get(type) ?? '',
			types,
			files: Object.assign(files, { item: (index: number) => files[index] ?? null, length: files.length }),
			effectAllowed: 'copy',
			dropEffect: 'copy',
		},
	} as unknown as DragEvent;
}

function mountEditingDom(editor: TestEditor): { editable: HTMLElement; destroy(): void } {
	const editable = document.createElement('div');
	document.body.appendChild(editable);
	const domConverter = new view.DomConverter(editor.editing.view);
	const renderer = new view.Renderer(domConverter, editor.editing.view);
	editor.editing.view.attachRenderer(renderer);
	renderer.attachTo(editable);
	editor.editing.forceRender();
	return {
		editable,
		destroy() {
			renderer.destroy();
			editable.remove();
		},
	};
}

function createInternalMoveEvents(text: string): { dragStart: DragEvent; drop: DragEvent } {
	const store = new Map<string, string>();
	store.set('text/plain', text);
	store.set('text/html', `<p>${text}</p>`);
	const dataTransfer = {
		getData: (type: string) => store.get(type) ?? '',
		setData: (type: string, value: string) => {
			store.set(type, value);
		},
		files: Object.assign([], { item: () => null, length: 0 }),
		effectAllowed: 'copyMove',
		dropEffect: 'move',
	};
	const dragStart = {
		preventDefault: vi.fn(),
		dataTransfer,
	} as unknown as DragEvent;
	const drop = {
		preventDefault: vi.fn(),
		dataTransfer,
	} as unknown as DragEvent;
	return { dragStart, drop };
}

function createImageDragStartEvent(target: EventTarget): DragEvent & {
	readonly setDragImage: ReturnType<typeof vi.fn>;
} {
	const setDragImage = vi.fn();
	const store = new Map<string, string>();
	return {
		preventDefault: vi.fn(),
		target,
		setDragImage,
		dataTransfer: {
			getData: (type: string) => store.get(type) ?? '',
			setData: (type: string, value: string) => {
				store.set(type, value);
			},
			setDragImage,
			files: Object.assign([], { item: () => null, length: 0 }),
			effectAllowed: 'copyMove',
			dropEffect: 'move',
		},
	} as unknown as DragEvent & { readonly setDragImage: ReturnType<typeof vi.fn> };
}

describe('DragDropPipeline', () => {
	it('row 12588 / reference-editor#13366: dragover avoids touching dataTransfer.files during image drags', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Drop here</p>' });
		let filesReads = 0;
		const event = {
			preventDefault: vi.fn(),
			dataTransfer: {
				get files() {
					filesReads++;
					return Object.assign([], { item: () => null, length: 0 });
				},
				effectAllowed: 'copy',
				dropEffect: 'copy',
			},
		} as unknown as DragEvent;

		editor.editing.view.fire('dragover', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(filesReads).toBe(0);
		await editor.destroy();
	});

	it('drops external HTML through the import pipeline', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createDropEvent(readFixture('input.html'));

		editor.editing.view.fire('drop', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(readFixture('expected-output.html'));
		await editor.destroy();
	});

	it('row 13830 / reference-editor#15359: read-only mode blocks drag-and-drop insertion', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Locked</p>' });
		editor.isReadOnly = true;
		const event = createDropEvent('<p>Dropped widget</p>');

		editor.editing.view.fire('drop', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p>Locked</p>');
		await editor.destroy();
	});

	it('moves selected plain text within the editor on internal drop', async () => {
		const editor = await TestEditor.create({ initialData: '<p>ABC</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 1)),
			);
		});

		const { dragStart, drop } = createInternalMoveEvents('A');
		editor.editing.view.fire('dragstart', dragStart);
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		editor.editing.view.fire('drop', drop);

		expect(drop.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p>BCA</p>');
		await editor.destroy();
	});

	it('row 12715 / reference-editor#13601: exposes the drop target selection to clipboardInput handlers', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Before</p><p>DropHere</p>' });
		const dom = mountEditingDom(editor);
		try {
			const firstParagraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(firstParagraph, 'end'));
			});

			editor.editing.view.on('clipboardInput', (_eventInfo, data) => {
				const input = data as {
					readonly domEvent: DragEvent;
					preventDefault(): void;
				};
				const tagData = input.domEvent.dataTransfer?.getData('tag') ?? '';
				if (!tagData) return;
				input.preventDefault();
				editor.model.change(writer => {
					writer.insertText(tagData, editor.model.selection.getFirstPosition()!);
				});
			});

			const secondParagraphDom = dom.editable.querySelectorAll('p')[1]!;
			const drop = createDropEvent('', [], {
				target: secondParagraphDom,
				clientY: 1,
				data: { tag: 'Testing' },
			});

			editor.editing.view.fire('drop', drop);

			expect(drop.preventDefault).toHaveBeenCalledTimes(1);
			expect(editor.getData()).toBe('<p>Before</p><p>DropHereTesting</p>');
		} finally {
			dom.destroy();
			await editor.destroy();
		}
	});

	it('row 12738 / reference-editor#13645: keeps the editable focused after an external drop', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Before</p><p>DropHere</p>' });
		const dom = mountEditingDom(editor);
		try {
			dom.editable.tabIndex = 0;
			const outside = document.createElement('button');
			document.body.appendChild(outside);
			outside.focus();
			expect(document.activeElement).toBe(outside);

			const secondParagraphDom = dom.editable.querySelectorAll('p')[1]!;
			const drop = createDropEvent('<p>Dragged</p>', [], {
				target: secondParagraphDom,
				clientY: 1,
			});

			editor.editing.view.fire('drop', drop);

			expect(drop.preventDefault).toHaveBeenCalledTimes(1);
			expect(document.activeElement).toBe(dom.editable);
			outside.remove();
		} finally {
			dom.destroy();
			await editor.destroy();
		}
	});

	it('row 13657 / reference-editor#15087: dropping GHS tile markup around raw HTML columns does not throw', async () => {
		const editor = await TestEditor.create(
			{
				initialData:
					'<div class="columns"><div class="tile"><p>One</p></div><div class="tile"><p>Two</p></div></div>',
				generalHtmlSupport: {
					allow: [{ name: 'div', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, Clipboard],
		);
		const dom = mountEditingDom(editor);
		try {
			const firstTile = dom.editable.querySelector('.tile')!;
			const drop = createDropEvent('<div class="tile"><p>Dropped</p></div>', [], {
				target: firstTile,
				clientY: 1,
			});

			expect(() => editor.editing.view.fire('drop', drop)).not.toThrow();
			expect(drop.preventDefault).toHaveBeenCalledTimes(1);
			expect(editor.getData()).toContain('<div class="tile"><p>One</p></div>');
			expect(editor.getData()).toContain('<div class="tile"><p>Two</p></div>');
		} finally {
			dom.destroy();
			await editor.destroy();
		}
	});

	it('row 13409 / reference-editor#14709: internal drag dropped into its own selected table is ignored', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<table><tr><td><p>A</p></td></tr></table><p>After</p>' },
			[Paragraph, Table, Clipboard],
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cellParagraph = ((table.getChild(0) as model.Element).getChild(0) as model.Element).getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(table));
		});
		const { dragStart, drop } = createInternalMoveEvents('A');

		editor.editing.view.fire('dragstart', dragStart);
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(cellParagraph, 0));
		});
		editor.editing.view.fire('drop', drop);

		expect(drop.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td></tr></table><p>After</p>');
		await editor.destroy();
	});

	it('row 13429 / reference-editor#14738: dragstart HTML preserves inline formatting for cross-editor drops', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p><strong>Bold</strong> and <em>italic</em></p>' },
			[Paragraph, BoldEditing, ItalicEditing, Clipboard],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph as model.Element));
		});
		const { dragStart } = createInternalMoveEvents('');

		editor.editing.view.fire('dragstart', dragStart);

		expect(dragStart.dataTransfer?.getData('text/plain')).toBe('Bold and italic');
		expect(dragStart.dataTransfer?.getData('text/html')).toBe(
			'<p><strong>Bold</strong> and <em>italic</em></p>',
		);
		await editor.destroy();
	});

	it('row 13435 / reference-editor#14744: constrains large image native drag previews to half the editable area', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<figure class="image"><img src="/images/huge.png" alt="Huge"></figure><p>below</p>' },
			[Paragraph, ImageEditing, Clipboard],
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		const dom = mountEditingDom(editor);
		Object.defineProperty(dom.editable, 'getBoundingClientRect', {
			configurable: true,
			value: () => new DOMRect(0, 0, 400, 300),
		});
		const domImage = dom.editable.querySelector('img')!;
		Object.defineProperties(domImage, {
			naturalWidth: { configurable: true, value: 1200 },
			naturalHeight: { configurable: true, value: 900 },
		});
		const dragStart = createImageDragStartEvent(domImage);

		try {
			editor.editing.view.fire('dragstart', dragStart);

			expect(dragStart.setDragImage).toHaveBeenCalledTimes(1);
			const [preview] = dragStart.setDragImage.mock.calls[0]!;
			expect(preview).toBeInstanceOf(HTMLImageElement);
			expect((preview as HTMLImageElement).style.maxWidth).toBe('200px');
			expect((preview as HTMLImageElement).style.maxHeight).toBe('150px');

			editor.editing.view.fire('dragend', new DragEvent('dragend', { bubbles: true, cancelable: true }));
			expect(document.body.contains(preview as Node)).toBe(false);
		} finally {
			dom.destroy();
			await editor.destroy();
		}
	});

	it('row 14047 / reference-editor#15700: dragging an uploaded image without alt uses a temporary alt fallback', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<figure class="image"><img src="/images/no-alt.png" alt=""></figure><p>below</p>' },
			[Paragraph, ImageEditing, Clipboard],
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		const dom = mountEditingDom(editor);
		const domImage = dom.editable.querySelector('img')!;
		const dragStart = createImageDragStartEvent(domImage);

		try {
			expect(domImage.getAttribute('alt')).toBe('');

			editor.editing.view.fire('dragstart', dragStart);

			expect(domImage.getAttribute('alt')).toBe('image');
			expect(domImage.getAttribute('data-editor-clone-drag-alt-fallback')).toBe('true');
			const [preview] = dragStart.setDragImage.mock.calls[0]!;
			expect((preview as HTMLImageElement).getAttribute('alt')).toBe('image');

			editor.editing.view.fire('dragend', new DragEvent('dragend', { bubbles: true, cancelable: true }));
			expect(domImage.getAttribute('alt')).toBe('');
			expect(domImage.hasAttribute('data-editor-clone-drag-alt-fallback')).toBe(false);
			expect(editor.getData()).toBe('<figure class="image"><img src="/images/no-alt.png" alt=""></figure><p>below</p>');
		} finally {
			dom.destroy();
			await editor.destroy();
		}
	});

	it('row 14123 / reference-editor#15805: moving an image without caption or alt keeps the image in the editor', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<figure class="image"><img src="/images/no-alt.png" alt=""></figure><p>below</p>' },
			[Paragraph, ImageEditing, Clipboard],
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		const dom = mountEditingDom(editor);
		const domImage = dom.editable.querySelector('img')!;
		const paragraph = dom.editable.querySelector('p')!;
		const dragStart = createImageDragStartEvent(domImage);

		try {
			editor.editing.view.fire('dragstart', dragStart);
			const drop = {
				preventDefault: vi.fn(),
				target: paragraph,
				clientY: 999,
				dataTransfer: dragStart.dataTransfer,
			} as unknown as DragEvent;

			editor.editing.view.fire('drop', drop);

			expect(drop.preventDefault).toHaveBeenCalledTimes(1);
			expect(editor.getData()).toBe(
				'<p>below</p><figure class="image"><img src="/images/no-alt.png" alt=""></figure>',
			);
		} finally {
			dom.destroy();
			await editor.destroy();
		}
	});

	it('row 14215 / reference-editor#15952: moving an image with a data marker keeps the widget visible', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<figure class="image"><img src="/images/commented.png" alt="Commented"></figure><p>below</p>' },
			[Paragraph, ImageEditing, Clipboard],
		);
		editor.conversion.for('upcast').markerToData({ model: 'comment', view: 'span' });
		editor.conversion.for('dataDowncast').markerToData({ model: 'comment', view: 'span' });
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.addMarker('comment:widget', {
				range: writer.createRangeOn(image),
				usingOperation: true,
				affectsData: true,
			});
			writer.setSelection(writer.createRangeOn(image));
		});
		const dom = mountEditingDom(editor);
		const domImage = dom.editable.querySelector('img')!;
		const paragraph = dom.editable.querySelector('p')!;
		const dragStart = createImageDragStartEvent(domImage);

		try {
			editor.editing.view.fire('dragstart', dragStart);
			const drop = {
				preventDefault: vi.fn(),
				target: paragraph,
				clientY: 999,
				dataTransfer: dragStart.dataTransfer,
			} as unknown as DragEvent;

			editor.editing.view.fire('drop', drop);

			expect(drop.preventDefault).toHaveBeenCalledTimes(1);
			expect(editor.getData()).toContain('<figure class="image"><img src="/images/commented.png" alt="Commented"></figure>');
			expect(editor.getData()).toContain('<p>below</p>');
		} finally {
			dom.destroy();
			await editor.destroy();
		}
	});

	it('drops an external image next to a selected image instead of replacing it (#14710)', async () => {
		const uploadedSrc = '/uploads/drop.png';
		const editor = await TestEditor.create(
			{
				image: {
					upload: {
						adapter: () => ({
							async upload() {
								return { src: uploadedSrc };
							},
						}),
					},
				},
			},
			[Paragraph, ImageEditing, Clipboard],
		);
		editor.setData('<figure class="image"><img src="/images/selected.png"></figure><p>below</p>');

		const selectedImage = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(selectedImage));
		});

		const drop = createDropEvent('', [new File(['png'], 'drop.png', { type: 'image/png' })]);
		editor.editing.view.fire('drop', drop);
		await waitFor(() => editor.getData().includes(uploadedSrc));

		expect(drop.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/images/selected.png" alt=""></figure><figure class="image"><img src="/uploads/drop.png" alt=""></figure><p>below</p>',
		);
		await editor.destroy();
	});

	it('row 29849 / tinymce#9996: dropping multiple same-content image files uploads each file', async () => {
		const uploadedNames: string[] = [];
		const editor = await TestEditor.create(
			{
				image: {
					upload: {
						adapter: context => ({
							async upload() {
								uploadedNames.push(context.file.name);
								return { src: `/uploads/${context.file.name}` };
							},
						}),
					},
				},
			},
			[Paragraph, ImageEditing, Clipboard],
		);
		editor.setData('<p>below</p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		const drop = createDropEvent('', [
			new File(['same-bytes'], 'image-a.png', { type: 'image/png' }),
			new File(['same-bytes'], 'image-b.png', { type: 'image/png' }),
		]);
		editor.editing.view.fire('drop', drop);
		await waitFor(() => uploadedNames.length === 2);

		expect(drop.preventDefault).toHaveBeenCalledTimes(1);
		expect(uploadedNames).toEqual(['image-a.png', 'image-b.png']);
		expect(editor.getData()).toContain('/uploads/image-a.png');
		expect(editor.getData()).toContain('/uploads/image-b.png');
		await editor.destroy();
	});

	it('row 13374 / reference-editor#14654: image file drop upload can be disabled without removing image commands', async () => {
		const adapterFactory = vi.fn(() => ({
			async upload() {
				return { src: '/uploads/drop.png' };
			},
		}));
		const editor = await TestEditor.create(
			{
				initialData: '<p>below</p>',
				image: {
					upload: {
						adapter: adapterFactory,
						dragAndDrop: false,
					},
				},
			},
			[Paragraph, ImageEditing, Clipboard],
		);

		const drop = createDropEvent('', [new File(['png'], 'drop.png', { type: 'image/png' })]);
		editor.editing.view.fire('drop', drop);

		expect(drop.preventDefault).not.toHaveBeenCalled();
		expect(adapterFactory).not.toHaveBeenCalled();
		expect(editor.commands.get('uploadImage')).toBeTruthy();
		expect(editor.getData()).toBe('<p>below</p>');
		await editor.destroy();
	});

	it('reverse row 26765 / tinymce#4184: external single-image drags insert the image without list parents', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, List, ImageEditing, Clipboard]);
		const drop = createDropEvent("<ul><li><img src='/foo.jpg' alt='Foo'></li></ul>");

		editor.editing.view.fire('drop', drop);

		expect(drop.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('<figure class="image"><img src="/foo.jpg" alt="Foo"></figure>');
		expect(editor.getData()).not.toContain('<ul>');
		expect(editor.getData()).not.toContain('<li>');
		await editor.destroy();
	});
});

async function waitFor(predicate: () => boolean, timeoutMs = 500): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() <= deadline) {
		if (predicate()) return;
		await new Promise(resolve => setTimeout(resolve, 10));
	}
	throw new Error('Timed out waiting for condition');
}
