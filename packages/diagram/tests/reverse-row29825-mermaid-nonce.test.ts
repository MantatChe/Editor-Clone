// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMermaidRenderer } from '../src/diagramconfig.js';

describe('row 29825 / tinymce#9910: Mermaid lazy-loader CSP nonce', () => {
	afterEach(() => {
		document.head.replaceChildren();
		delete (window as Window & { mermaid?: unknown }).mermaid;
		vi.restoreAllMocks();
	});

	it('propagates the Editor Clone root nonce to the Mermaid script', async () => {
		const rootScript = document.createElement('script');
		rootScript.dataset.editorCloneRoot = 'true';
		rootScript.nonce = 'diagram-request-nonce';
		document.head.appendChild(rootScript);

		let loadedScript: HTMLScriptElement | null = null;
		vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
			loadedScript = node as HTMLScriptElement;
			return node;
		});

		const container = document.createElement('div');
		const rendering = createMermaidRenderer('/mermaid.js')('graph TD; A-->B;', container);

		expect(loadedScript!.src).toBe('http://localhost:3000/mermaid.js');
		expect(loadedScript!.nonce).toBe('diagram-request-nonce');

		(window as Window & {
			mermaid?: {
				initialize: ReturnType<typeof vi.fn>;
				render: ReturnType<typeof vi.fn>;
			};
		}).mermaid = {
			initialize: vi.fn(),
			render: vi.fn().mockResolvedValue({ svg: '<svg><text>diagram</text></svg>' }),
		};
		loadedScript!.dispatchEvent(new Event('load'));

		await rendering;
		expect(container.innerHTML).toBe('<svg><text>diagram</text></svg>');
	});
});
