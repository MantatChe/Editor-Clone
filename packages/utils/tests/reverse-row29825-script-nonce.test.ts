// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadScript, resolveScriptNonce } from '../src/index.js';

describe('row 29825 / tinymce#9910: root CSP nonce propagation', () => {
	afterEach(() => {
		document.head.replaceChildren();
		vi.restoreAllMocks();
	});

	it('copies the entry-point nonce to a dynamically loaded script', async () => {
		const rootScript = document.createElement('script');
		rootScript.nonce = 'request-nonce-29825';
		rootScript.dataset.editorCloneRoot = 'true';
		document.head.appendChild(rootScript);

		let appendedScript: HTMLScriptElement | null = null;
		vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
			appendedScript = node as HTMLScriptElement;
			return node;
		});

		const loading = loadScript('/plugins/diagram.js', { document });
		expect(appendedScript).toBeInstanceOf(HTMLScriptElement);
		expect(appendedScript!.nonce).toBe('request-nonce-29825');
		expect(appendedScript!.getAttribute('nonce')).toBe('request-nonce-29825');

		appendedScript!.dispatchEvent(new Event('load'));
		await expect(loading).resolves.toBe(appendedScript);
	});

	it('prefers an explicit nonce and supports a supplied root script outside the document', async () => {
		const rootScript = document.createElement('script');
		rootScript.nonce = 'root-nonce';
		expect(resolveScriptNonce({ document, rootScript })).toBe('root-nonce');

		let appendedScript: HTMLScriptElement | null = null;
		vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
			appendedScript = node as HTMLScriptElement;
			return node;
		});

		const loading = loadScript('https://cdn.example.test/plugin.js', {
			document,
			rootScript,
			nonce: 'explicit-nonce',
		});
		expect(appendedScript!.nonce).toBe('explicit-nonce');
		appendedScript!.dispatchEvent(new Event('load'));
		await loading;
	});

	it('does not invent a nonce when the root entry point has none', async () => {
		const rootScript = document.createElement('script');
		rootScript.dataset.editorCloneRoot = 'true';
		document.head.appendChild(rootScript);

		let appendedScript: HTMLScriptElement | null = null;
		vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
			appendedScript = node as HTMLScriptElement;
			return node;
		});

		const loading = loadScript('/plugins/plain.js', { document });
		expect(appendedScript!.hasAttribute('nonce')).toBe(false);
		appendedScript!.dispatchEvent(new Event('load'));
		await loading;
	});
});
