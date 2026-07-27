// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LINK_HREF } from '@editor-clone/link';
import { HardBreak } from '../../hard-break/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { IMAGE_BLOCK, IMAGE_INLINE, Image } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const FIRST_IMAGE = 'https://example.com/first-image.png';
const SECOND_IMAGE = 'https://example.com/second-image.png';
const HREF = 'https://example.com';

describe('issue 18961 / mixed linked image paste', () => {
	it('preserves text and every image when a link contains mixed block-image content', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<a href="${HREF}">Text before<img src="${FIRST_IMAGE}">Text between<img src="${SECOND_IMAGE}">Text after</a>`,
		);

		const data = editor.getData();
		expect(data).toContain('Text before');
		expect(data).toContain('Text between');
		expect(data).toContain('Text after');
		expect(data.match(/<img /g)?.length).toBe(2);
		expect(data).toContain(FIRST_IMAGE);
		expect(data).toContain(SECOND_IMAGE);

		const images: model.Element[] = [];
		const visit = (node: model.Node): void => {
			if (!(node instanceof model.Element)) return;
			if (node.name === IMAGE_BLOCK || node.name === IMAGE_INLINE) images.push(node);
			for (const child of node.getChildren()) visit(child);
		};
		visit(editor.model.getRoot('main')!);
		expect(images).toHaveLength(2);
		expect(images.map(image => image.getAttribute('src'))).toEqual([FIRST_IMAGE, SECOND_IMAGE]);
		expect(images.map(image => image.getAttribute(LINK_HREF))).toEqual([HREF, HREF]);

		await editor.destroy();
	});
});

describe('issue 18924 / image insertion after multiple soft breaks', () => {
	it('inserts the image at the caret instead of before the paragraph text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HardBreak, Image]);
		editor.setData('<p>hi there!<br><br><br>&nbsp;</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset - 1));
		});

		editor.execute('insertImage', { src: FIRST_IMAGE });
		const data = editor.getData();
		expect(data.indexOf('<figure')).toBeGreaterThan(data.indexOf('hi there!'));
		expect(data).toContain(FIRST_IMAGE);

		await editor.destroy();
	});
});
