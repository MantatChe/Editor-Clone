// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { AssetServerController, createAssetFastifyServer } from '../src/index.js';

function pngBytes(): Uint8Array {
	return new Uint8Array([137, 80, 78, 71]);
}

describe('AssetServerController', () => {
	it('stores uploaded images with categories, search, file URLs, and responsive variants', () => {
		const controller = new AssetServerController({
			baseUrl: '/asset-api/',
			now: () => 0,
			variantWidths: [320, 640],
		});
		const asset = controller.uploadAsset({
			filename: 'Hero.png',
			mimeType: 'image/png',
			category: 'hero',
			alt: 'Hero alt',
			data: pngBytes(),
		});

		expect(asset.url).toBe('/asset-api/files/asset-1/original');
		expect(asset.variants.map(variant => `${variant.url} ${variant.width}`)).toEqual([
			'/asset-api/files/asset-1/320w 320',
			'/asset-api/files/asset-1/640w 640',
		]);
		expect(controller.listCategories()).toEqual([{ id: 'hero', label: 'hero', count: 1 }]);
		expect(controller.listAssets({ search: 'hero' })).toHaveLength(1);
		expect(controller.getFile(asset.id, '320w')?.bytes).toEqual(pngBytes());
	});

	it('rejects non-image uploads', () => {
		const controller = new AssetServerController();
		expect(() =>
			controller.uploadAsset({ filename: 'text.txt', mimeType: 'text/plain', data: new Uint8Array([1]) }),
		).toThrow('image uploads only');
	});
});

describe('createAssetFastifyServer', () => {
	it('exposes JSON upload, category, search, and file routes', async () => {
		const { app } = createAssetFastifyServer({ baseUrl: '/', now: () => 0, variantWidths: [320] });
		const upload = await app.inject({
			method: 'POST',
			url: '/assets',
			payload: {
				filename: 'upload.png',
				mimeType: 'image/png',
				category: 'uploads',
				dataUrl: `data:image/png;base64,${Buffer.from(pngBytes()).toString('base64')}`,
			},
		});
		expect(upload.statusCode).toBe(201);
		const body = upload.json() as { asset: { id: string; variants: Array<{ width: number }> } };
		expect(body.asset.variants[0]?.width).toBe(320);

		const list = await app.inject({ method: 'GET', url: '/assets?category=uploads&search=upload' });
		expect(list.json<{ assets: unknown[] }>().assets).toHaveLength(1);

		const file = await app.inject({ method: 'GET', url: `/files/${body.asset.id}/original` });
		expect(file.statusCode).toBe(200);
		expect(file.headers['content-type']).toContain('image/png');
		await app.close();
	});
});
