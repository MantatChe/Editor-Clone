// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	MEDIA_EMBED_CLASS,
	MEDIA_EMBED_MARKER,
	MEDIA_EMBED_MODEL,
	MEDIA_EMBED_STYLE,
	MEDIA_PROVIDER_ATTRIBUTE,
	MEDIA_URL_ATTRIBUTE,
} from '@editor-clone/media-embed';
import { MEDIA_EMBED_RESIZE_COMMAND, MEDIA_EMBED_RESIZE_CORNERS, MEDIA_EMBED_WIDTH } from '../src/constants.js';
import {
	findMediaEmbedWrapperViewElement,
	countViewResizeHandles,
	findWidgetViewElement,
} from '../src/mediaembedresizeutils.js';
import { flushCommandRefresh, TestEditor } from './_helpers.js';

const YOUTUBE_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const YOUTUBE_IFRAME = 'https://www.youtube.com/embed/dQw4w9WgXcQ';

type ResizeEditingInternals = {
	_drag: {
		embed: model.Element;
		corner: string;
		startPointerX: number;
		startWidthPx: number;
		modelWidthAtStart: string | null;
	} | null;
	_handlePointerUp(event: PointerEvent): void;
};

function getResizeEditing(editor: TestEditor): ResizeEditingInternals {
	return editor.plugins.get('MediaEmbedResizeEditing') as unknown as ResizeEditingInternals;
}

function mediaHtml(style = ''): string {
	const styleAttr = style ? ` style="${style}"` : '';
	return (
		`<div class="${MEDIA_EMBED_CLASS}" ${MEDIA_EMBED_MARKER}="true" data-url="${YOUTUBE_URL}" data-provider="youtube"${styleAttr}>` +
		`<iframe src="about:blank" frameborder="0" allowfullscreen loading="lazy"></iframe></div>`
	);
}

function firstEmbed(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function selectEmbed(editor: TestEditor, embed: model.Element): void {
	editor.model.change(writer => writer.setSelection(writer.createRangeOn(embed)));
}

function countCornerHandlesOnWidget(editor: TestEditor, embed: model.Element): number {
	return countViewResizeHandles(editor.editing.mapper, embed);
}

describe('MediaEmbedResize', () => {
	it('round-trips media embed wrapper width through data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml('width:360px'));

		const embed = firstEmbed(editor);
		expect(embed.name).toBe(MEDIA_EMBED_MODEL);
		expect(embed.getAttribute(MEDIA_EMBED_WIDTH)).toBe('360px');
		expect(embed.getAttribute(MEDIA_URL_ATTRIBUTE)).toBe(YOUTUBE_URL);
		expect(embed.getAttribute(MEDIA_PROVIDER_ATTRIBUTE)).toBe('youtube');
		expect(editor.getData()).toContain('style="width:360px"');
		expect(editor.getData()).toContain(YOUTUBE_IFRAME);
		await editor.destroy();
	});

	it('upcasts legacy figure wrapper width when resize is loaded', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="media" data-url="${YOUTUBE_URL}" style="width:420px">` +
				'<iframe src="about:blank"></iframe></figure>',
		);

		const embed = firstEmbed(editor);
		expect(embed.getAttribute(MEDIA_EMBED_WIDTH)).toBe('420px');
		expect(editor.getData()).toContain('style="width:420px"');
		await editor.destroy();
	});

	it('preserves media embed style classes while upcasting wrapper width', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			mediaHtml('width:360px').replace(MEDIA_EMBED_CLASS, `${MEDIA_EMBED_CLASS} media-embed-style-side`),
		);

		const embed = firstEmbed(editor);
		expect(embed.getAttribute(MEDIA_EMBED_WIDTH)).toBe('360px');
		expect(embed.getAttribute(MEDIA_EMBED_STYLE)).toBe('side');
		expect(editor.getData()).toContain('style="width:360px"');
		expect(editor.getData()).toContain('media-embed-style-side');
		await editor.destroy();
	});

	it('omits empty style attribute when media embed has no width', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml());

		expect(firstEmbed(editor).hasAttribute(MEDIA_EMBED_WIDTH)).toBe(false);
		expect(editor.getData()).not.toContain('style=""');
		await editor.destroy();
	});

	it('persists resizeMediaEmbed as an undoable width attribute', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml());
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();
		expect(editor.commands.get(MEDIA_EMBED_RESIZE_COMMAND)?.isEnabled).toBe(true);

		editor.execute(MEDIA_EMBED_RESIZE_COMMAND, { width: '480px', embed });
		expect(embed.getAttribute(MEDIA_EMBED_WIDTH)).toBe('480px');
		expect(editor.getData()).toContain('width:480px');

		await flushCommandRefresh();
		expect(editor.commands.get('undo')?.isEnabled).toBe(true);
		editor.execute('undo');
		expect(embed.hasAttribute(MEDIA_EMBED_WIDTH)).toBe(false);
		await editor.destroy();
	});

	it('clears width through resizeMediaEmbed null payload', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml('width:300px'));
		const embed = firstEmbed(editor);

		selectEmbed(editor, embed);
		await flushCommandRefresh();
		editor.execute(MEDIA_EMBED_RESIZE_COMMAND, { width: null, embed });
		expect(embed.hasAttribute(MEDIA_EMBED_WIDTH)).toBe(false);
		expect(editor.getData()).not.toContain('width:300px');
		await editor.destroy();
	});

	it('renders four corner handles on a selected media embed view widget', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml());
		editor.editing.forceRender();
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();

		expect(findWidgetViewElement(editor.editing.mapper, embed)).not.toBeNull();
		expect(countCornerHandlesOnWidget(editor, embed)).toBe(MEDIA_EMBED_RESIZE_CORNERS.length);
		await editor.destroy();
	});

	it('clears handles on the previous media embed when selection moves', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml('width:240px') + mediaHtml('width:300px'));
		editor.editing.forceRender();
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const second = root.getChild(1) as model.Element;

		selectEmbed(editor, first);
		await flushCommandRefresh();
		expect(countCornerHandlesOnWidget(editor, first)).toBe(MEDIA_EMBED_RESIZE_CORNERS.length);
		expect(countCornerHandlesOnWidget(editor, second)).toBe(0);

		selectEmbed(editor, second);
		await flushCommandRefresh();
		expect(countCornerHandlesOnWidget(editor, first)).toBe(0);
		expect(countCornerHandlesOnWidget(editor, second)).toBe(MEDIA_EMBED_RESIZE_CORNERS.length);
		await editor.destroy();
	});

	it('does not scan the view subtree to clear handles when no media embed is tracked', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p>');
		const editing = getResizeEditing(editor) as ResizeEditingInternals & {
			_clearResizeHandles: () => void;
		};
		let clears = 0;
		const original = editing._clearResizeHandles.bind(editing);
		editing._clearResizeHandles = () => {
			clears += 1;
			original();
		};
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.insertText('!', {}, paragraph, 'end'));

		expect(clears).toBe(0);
		await editor.destroy();
	});

	it('nudges width with Shift+ArrowRight on the selected media embed', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml('width:300px'));
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }),
		);
		expect(embed.getAttribute(MEDIA_EMBED_WIDTH)).toBe('310px');
		await editor.destroy();
	});

	it('nudges percent widths when media embed resize unit is percent', async () => {
		const editor = await TestEditor.create({ mediaEmbed: { resize: { unit: '%', stepPercent: 5 } } });
		editor.setData(mediaHtml('width:40%'));
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }),
		);
		expect(embed.getAttribute(MEDIA_EMBED_WIDTH)).toBe('45%');
		await editor.destroy();
	});

	it('Escape during drag reverts preview without changing model width', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml('width:300px'));
		editor.editing.forceRender();
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();

		const plugin = getResizeEditing(editor);
		plugin._drag = {
			embed,
			corner: 'se',
			startPointerX: 0,
			startWidthPx: 300,
			modelWidthAtStart: '300px',
		};
		editor.editing.view.change(writer => {
			const wrapper = findMediaEmbedWrapperViewElement(findWidgetViewElement(editor.editing.mapper, embed));
			if (wrapper) writer.setAttribute(wrapper, 'style', 'width:420px;max-width:100%');
		});

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(embed.getAttribute(MEDIA_EMBED_WIDTH)).toBe('300px');
		const previewStyle = findMediaEmbedWrapperViewElement(
			findWidgetViewElement(editor.editing.mapper, embed),
		)?.getAttribute('style');
		expect(previewStyle).toContain('width:300px');
		await editor.destroy();
	});

	it('pointerup with zero delta skips model write and reverts preview', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml());
		editor.editing.forceRender();
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();

		const plugin = getResizeEditing(editor);
		plugin._drag = {
			embed,
			corner: 'se',
			startPointerX: 120,
			startWidthPx: 260,
			modelWidthAtStart: null,
		};
		editor.editing.view.change(writer => {
			const wrapper = findMediaEmbedWrapperViewElement(findWidgetViewElement(editor.editing.mapper, embed));
			if (wrapper) writer.setAttribute(wrapper, 'style', 'width:300px;max-width:100%');
		});

		plugin._handlePointerUp({ clientX: 120, button: 0, preventDefault() {} } as PointerEvent);
		expect(embed.hasAttribute(MEDIA_EMBED_WIDTH)).toBe(false);
		await editor.destroy();
	});
});
