// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import {
	CONTENT_MINIMAP_COMMAND,
	CONTENT_MINIMAP_STYLE_ID,
	ContentMinimap,
	ContentMinimapEditing,
	computeMinimapMetrics,
	installContentMinimapStyles,
	readContentMinimapSettings,
	renderMinimapPreview,
	scrollTopFromMinimapClick,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('computeMinimapMetrics', () => {
	it('scales content and viewport to the panel width', () => {
		const metrics = computeMinimapMetrics(1000, 200, 400, 800, 120);
		expect(metrics.scale).toBe(0.15);
		expect(metrics.contentHeight).toBe(150);
		expect(metrics.viewportTop).toBe(30);
		expect(metrics.viewportHeight).toBe(60);
	});

	it('row 11714 / reference-editor#12110: clamps zero-height Android visual viewport metrics above zero', () => {
		const metrics = computeMinimapMetrics(0, 0, 0, 800, 120);

		expect(metrics.contentHeight).toBeGreaterThan(0);
		expect(metrics.viewportHeight).toBeGreaterThan(0);
	});

});

describe('scrollTopFromMinimapClick', () => {
	it('maps a click position to a centered scroll offset', () => {
		const metrics = computeMinimapMetrics(1000, 0, 400, 800, 120);
		expect(scrollTopFromMinimapClick(75, metrics)).toBe(300);
	});
});

describe('renderMinimapPreview', () => {
	it('clones editable child nodes instead of copying innerHTML', () => {
		const editable = document.createElement('div');
		editable.className = 'ck-editor__editable ck-content';
		const paragraph = document.createElement('p');
		paragraph.textContent = 'Hello';
		editable.appendChild(paragraph);

		const previewRoot = document.createElement('div');
		const metrics = computeMinimapMetrics(200, 0, 100, 800, 120);
		renderMinimapPreview(previewRoot, editable, metrics);

		const inner = previewRoot.querySelector('.editor-content-minimap__inner');
		expect(inner?.querySelector('.ck-editor__editable')).toBeNull();
		expect(inner?.querySelector('p')?.textContent).toBe('Hello');
		expect(inner?.firstChild).not.toBe(paragraph);
	});
});

describe('installContentMinimapStyles', () => {
	it('installs minimap stylesheet rules', () => {
		installContentMinimapStyles();
		const style = document.getElementById(CONTENT_MINIMAP_STYLE_ID);
		expect(style?.textContent).toContain('editor-content-minimap');
	});
});

describe('ContentMinimapEditing', () => {
	it('reads minimap settings from editor config', async () => {
		const editor = await TestEditor.create(
			{
				contentMinimap: { panelWidth: 96 },
			},
			[Paragraph, ContentMinimapEditing],
		);
		const settings = readContentMinimapSettings(editor);
		expect(settings.panelWidth).toBe(96);
		await editor.destroy();
	});

	it('toggles minimap visibility via command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ContentMinimapEditing]);
		const command = editor.commands.get(CONTENT_MINIMAP_COMMAND);
		expect(command?.value).toBe(false);
		editor.execute(CONTENT_MINIMAP_COMMAND);
		expect(command?.value).toBe(true);
		editor.execute(CONTENT_MINIMAP_COMMAND);
		expect(command?.value).toBe(false);
		await editor.destroy();
	});

	it('registers a toolbar toggle component', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ContentMinimap]);
		expect(editor.ui.componentFactory.has(CONTENT_MINIMAP_COMMAND)).toBe(true);
		const button = editor.ui.componentFactory.create(CONTENT_MINIMAP_COMMAND);
		expect(button).toBeTruthy();
		await editor.destroy();
	});
});
