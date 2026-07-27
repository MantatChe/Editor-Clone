// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	UploadcareLikeAdapter,
	createUploadcareLikeAdapterFactory,
	createUploadcareLikeImageResult,
	isUploadcareLikeAdapterFactory,
	normalizeUploadcareLikeAsset,
	type UploadcareLikeAsset,
	type UploadcareLikeProvider,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function pngFile(contents = 'png'): File {
	return new File([contents], 'tiny-pixel.png', { type: 'image/png' });
}

function okJson(payload: unknown, status = 200): Response {
	return {
		ok: status >= 200 && status < 300,
		status,
		json: async () => payload,
	} as Response;
}

function installFetch(payload: unknown): ReturnType<typeof vi.fn> {
	const fetchMock = vi.fn(async () => okJson(payload));
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('UploadcareLikeAdapter', () => {
	it('uploads through the reference HTTP API and inserts CDN transformation variants', async () => {
		const fetchMock = installFetch({
			file: {
				id: 'asset-1',
				url: 'https://cdn.example.test/original.png',
				name: 'Tiny pixel',
				mimeType: 'image/png',
			},
		});
		const editor = await TestEditor.create({
			uploadcareLikeAdapter: {
				apiBaseUrl: 'https://api.example.test/v1/',
				cdnBaseUrl: 'https://cdn.example.test/files/',
				publicKey: 'public-demo-key',
				headers: { 'X-Provider': 'demo' },
				withCredentials: true,
				transformations: [
					{ name: 'small', width: 320, format: 'webp' },
					{ name: 'large', width: 960, quality: 80 },
				],
				defaultSizes: '(max-width: 960px) 100vw, 960px',
			},
		});

		const result = (await editor.execute('uploadImage', { file: pngFile(), alt: 'Custom alt' })) as {
			src: string;
			srcset: string;
		};

		expect(result.src).toBe('https://cdn.example.test/files/asset-1/');
		expect(result.srcset).toBe(
			'https://cdn.example.test/files/asset-1/?w=320&fm=webp 320w, https://cdn.example.test/files/asset-1/?w=960&q=80 960w',
		);
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="https://cdn.example.test/files/asset-1/" alt="Tiny pixel" srcset="https://cdn.example.test/files/asset-1/?w=320&amp;fm=webp 320w, https://cdn.example.test/files/asset-1/?w=960&amp;q=80 960w" sizes="(max-width: 960px) 100vw, 960px"></figure><p></p>',
		);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0]! as [URL, RequestInit];
		expect(url.toString()).toBe('https://api.example.test/v1/files');
		expect(init.method).toBe('POST');
		expect(init.credentials).toBe('include');
		expect(init.headers).toMatchObject({ 'content-type': 'application/json', 'X-Provider': 'demo' });
		expect(JSON.parse(String(init.body))).toMatchObject({
			publicKey: 'public-demo-key',
			filename: 'tiny-pixel.png',
			mimeType: 'image/png',
		});
		await editor.destroy();
	});

	it('opens a picker abstraction and inserts the selected provider asset', async () => {
		const provider: UploadcareLikeProvider = {
			async uploadFile() {
				throw new Error('not used');
			},
			async openPicker() {
				return {
					id: 'picked-1',
					url: 'https://cdn.example.test/picked-original.png',
					name: 'Picked asset',
					mimeType: 'image/png',
					variants: [{ url: 'https://cdn.example.test/picked-640.png', width: 640 }],
				};
			},
		};
		const editor = await TestEditor.create({ uploadcareLikeAdapter: { provider } });

		const result = (await editor.execute('openUploadcareLikePicker')) as { asset: UploadcareLikeAsset };

		expect(result.asset.id).toBe('picked-1');
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="https://cdn.example.test/picked-original.png" alt="Picked asset" srcset="https://cdn.example.test/picked-640.png 640w" sizes="(max-width: 960px) 100vw, 960px"></figure><p></p>',
		);
		await editor.destroy();
	});

	it('can be installed through an explicit factory without the plugin replacing it', async () => {
		const provider: UploadcareLikeProvider = {
			async uploadFile() {
				return { id: 'factory-1', url: '/factory/original.png', mimeType: 'image/png' };
			},
		};
		const factory = createUploadcareLikeAdapterFactory({ provider });
		expect(isUploadcareLikeAdapterFactory(factory)).toBe(true);
		const editor = await TestEditor.create({ image: { upload: { adapter: factory } } }, [UploadcareLikeAdapter]);

		const result = (await editor.execute('uploadImage', { file: pngFile('factory') })) as { src: string };

		expect(result.src).toBe('/factory/original.png');
		await editor.destroy();
	});

	it('rejects competing upload adapters instead of silently overriding them', async () => {
		await expect(
			TestEditor.create({
				uploadcareLikeAdapter: { apiBaseUrl: 'https://api.example.test/' },
				image: {
					upload: {
						adapter: () => ({
							async upload() {
								return { src: '/uploads/file.png' };
							},
						}),
					},
				},
			}),
		).rejects.toThrow('conflicts with an existing image.upload.adapter');
	});

	it('normalizes third-party asset payloads and removes unsafe responsive variants', () => {
		const asset = normalizeUploadcareLikeAsset({
			uuid: 'safe-1',
			default: '/safe/original.png',
			filename: 'Safe image',
			variants: [
				{ url: '/safe/320.png', width: 320 },
				{ url: 'javascript:alert(1)', width: 640 },
			],
		});
		expect(asset?.id).toBe('safe-1');
		const result = createUploadcareLikeImageResult(asset!, {
			enabled: true,
			headers: {},
			withCredentials: false,
			maxBytes: 100,
			allowedMimeTypes: ['image/png'],
			transformations: [],
			defaultSizes: '100vw',
		});
		expect(result.srcset).toBe('/safe/320.png 320w');
	});

	it('fails fast when no provider or API base URL is configured', async () => {
		await expect(TestEditor.create()).rejects.toThrow('requires uploadcareLikeAdapter.apiBaseUrl');
	});
});
