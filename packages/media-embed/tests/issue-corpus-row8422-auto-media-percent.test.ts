// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { MediaEmbedEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const URL_WITH_PERCENT_ESCAPING =
	'https://encrypted-tbn0.gstatic.com/images?q=tbn%3AANd9GcS1MEI8oBxbxZBVrE6SJzgtRYRPSrOv4fQ5dSi7oQQNtxXbvaAd&usqp=CAU';

describe('issue corpus row 8422 / reference-editor#7488', () => {
	it('accepts percent-escaped URLs but does not claim an unsupported provider is auto-embeddable', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		const command = editor.commands.get('insertMediaEmbed') as {
			isAutoEmbedAllowed(url: string): boolean;
		};

		expect(new URL(URL_WITH_PERCENT_ESCAPING).search).toContain('%3A');
		expect(command.isAutoEmbedAllowed(URL_WITH_PERCENT_ESCAPING)).toBe(false);
		expect(editor.execute('insertMediaEmbed', { url: URL_WITH_PERCENT_ESCAPING })).toBe(false);
		expect(editor.getData()).toBe('<p></p>');

		await editor.destroy();
	});
});
