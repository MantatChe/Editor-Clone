// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, Plugin } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';

class AdjacentDataMarkers extends Plugin {
	static override readonly pluginName = 'AdjacentDataMarkers';

	override init(): void {
		this.editor.conversion.for('upcast').markerToData({ model: 'marker', view: 'marker-start' });
		this.editor.conversion.for('upcast').markerToData({ model: 'marker', view: 'marker-end' });
		this.editor.conversion.for('dataDowncast').markerToData({
			model: 'marker',
			view: (data, { writer }) => {
				const markerData = data as { markerName: string; boundary: 'start' | 'end' };
				const element = writer.createContainerElement(
					markerData.boundary === 'start' ? 'marker-start' : 'marker-end',
				);
				writer.setAttribute(element, 'name', markerData.markerName.replace(/^marker:/u, ''));
				return element;
			},
		});
	}
}

describe('reverse row 20196 / reference-editor#20196', () => {
	it('preserves nesting order for adjacent markers regardless of marker-name sorting', async () => {
		const editor = new Editor();
		await editor._bootstrap([Paragraph, AdjacentDataMarkers]);

		editor.setData(
			'<marker-start data-editor-clone-marker="marker" data-editor-clone-marker-name="marker:assume:outer" data-editor-clone-marker-boundary="start" name="assume:outer"></marker-start>' +
				'<marker-start data-editor-clone-marker="marker" data-editor-clone-marker-name="marker:assume:inner" data-editor-clone-marker-boundary="start" name="assume:inner"></marker-start>' +
				'<p>content</p>' +
				'<marker-end data-editor-clone-marker="marker" data-editor-clone-marker-name="marker:assume:inner" data-editor-clone-marker-boundary="end" name="assume:inner"></marker-end>' +
				'<marker-end data-editor-clone-marker="marker" data-editor-clone-marker-name="marker:assume:outer" data-editor-clone-marker-boundary="end" name="assume:outer"></marker-end>',
		);

		const boundaries = [
			...editor.getData().matchAll(/<(marker-(?:start|end))[^>]*data-editor-clone-marker-name="([^"]+)"/gu),
		].map(
			match => `${match[1]}:${match[2]}`,
		);
		expect(boundaries).toEqual([
			'marker-start:marker:assume:outer',
			'marker-start:marker:assume:inner',
			'marker-end:marker:assume:inner',
			'marker-end:marker:assume:outer',
		]);
		await editor.destroy();
	});
});
