// SPDX-License-Identifier: MIT

import type { PluginConstructor } from '@editor-clone/core';
import { HeadlessEditor, HEADLESS_EDITOR_DEFAULT_PLUGINS, type HeadlessEditorConfig } from '@editor-clone/headless-editor';

export interface VirtualRenderOptions {
	readonly plugins?: ReadonlyArray<PluginConstructor>;
	readonly editorConfig?: Omit<HeadlessEditorConfig, 'initialData' | 'plugins' | 'editableElement'>;
	readonly startBlock?: number;
	readonly blockCount?: number;
	readonly estimatedBlockHeight?: number;
	readonly onEditorCreated?: (editor: HeadlessEditor) => void;
}

export interface VirtualRenderResult {
	readonly html: string;
	readonly totalBlocks: number;
	readonly startBlock: number;
	readonly renderedBlocks: number;
	readonly beforeSpacerHeight: number;
	readonly afterSpacerHeight: number;
}

const DEFAULT_BLOCK_COUNT = 80;
const DEFAULT_BLOCK_HEIGHT = 28;
const BLOCK_SELECTOR = [
	'p',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'ul',
	'ol',
	'table',
	'figure',
	'blockquote',
	'pre',
	'details',
	'aside',
	'hr',
].join(',');

export async function renderVirtualHtml(
	data: string,
	options: VirtualRenderOptions = {},
): Promise<VirtualRenderResult> {
	const editor = await HeadlessEditor.create({
		...(options.editorConfig ?? {}),
		initialData: data,
		plugins: options.plugins ?? HEADLESS_EDITOR_DEFAULT_PLUGINS,
	});
	options.onEditorCreated?.(editor);
	try {
		return virtualizeRenderedHtml(editor.getData(), options);
	} finally {
		await editor.destroy();
	}
}

export function virtualizeRenderedHtml(html: string, options: VirtualRenderOptions = {}): VirtualRenderResult {
	const blocks = splitTopLevelBlocks(html);
	const totalBlocks = blocks.length;
	const blockCount = Math.max(1, Math.floor(options.blockCount ?? DEFAULT_BLOCK_COUNT));
	const startBlock = Math.max(0, Math.min(Math.floor(options.startBlock ?? 0), Math.max(0, totalBlocks - 1)));
	const rendered = blocks.slice(startBlock, startBlock + blockCount);
	const estimatedBlockHeight = Math.max(1, Math.floor(options.estimatedBlockHeight ?? DEFAULT_BLOCK_HEIGHT));
	const beforeSpacerHeight = startBlock * estimatedBlockHeight;
	const afterSpacerHeight = Math.max(0, totalBlocks - startBlock - rendered.length) * estimatedBlockHeight;
	return {
		html: [
			`<div data-editor-clone-virtual-document="true" data-total-blocks="${totalBlocks}" data-start-block="${startBlock}">`,
			`<div data-editor-clone-virtual-spacer="before" aria-hidden="true" style="height:${beforeSpacerHeight}px"></div>`,
			...rendered,
			`<div data-editor-clone-virtual-spacer="after" aria-hidden="true" style="height:${afterSpacerHeight}px"></div>`,
			'</div>',
		].join(''),
		totalBlocks,
		startBlock,
		renderedBlocks: rendered.length,
		beforeSpacerHeight,
		afterSpacerHeight,
	};
}

function splitTopLevelBlocks(html: string): string[] {
	if (typeof DOMParser !== 'undefined') {
		const doc = new DOMParser().parseFromString(`<main>${html}</main>`, 'text/html');
		const main = doc.querySelector('main');
		if (main) {
			const children = [...main.children];
			if (children.length > 0) return children.map(child => child.outerHTML);
		}
	}
	const matched = [
		...html.matchAll(
			new RegExp(
				`<(${BLOCK_SELECTOR.replace(/,/g, '|')})(?:\\s[^>]*)?>[\\s\\S]*?<\\/\\1>|<hr(?:\\s[^>]*)?>`,
				'gi',
			),
		),
	].map(match => match[0]);
	return matched.length ? matched : [html];
}
