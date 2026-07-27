// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	AssetManager,
	AssetManagerEditing,
	AssetManagerView,
	AssetRepository,
	InMemoryAssetManagerClient,
	createResponsiveSrcset,
	normalizeAssetRecord,
	type AssetRecord,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const demoAsset: AssetRecord = {
	id: 'hero',
	name: 'Hero image',
	category: 'hero',
	url: '/assets/hero/original.png',
	mimeType: 'image/png',
	alt: 'Hero alt',
	variants: [
		{ name: 'small', url: '/assets/hero/320.png', width: 320 },
		{ name: 'large', url: '/assets/hero/960.png', width: 960 },
	],
};

describe('AssetManager', () => {
	it('normalizes asset records and responsive srcset values safely', () => {
		expect(normalizeAssetRecord({ ...demoAsset, unsafe: 'ignored' })).toMatchObject({
			id: 'hero',
			url: demoAsset.url,
		});
		expect(createResponsiveSrcset(demoAsset.variants ?? [])).toBe(
			'/assets/hero/320.png 320w, /assets/hero/960.png 960w',
		);
		expect(
			createResponsiveSrcset([
				{ name: 'bad', url: 'javascript:alert(1)', width: 300 },
				{ name: 'ok', url: '/ok.png', width: 600 },
			]),
		).toBe('/ok.png 600w');
	});

	it('inserts selected assets with responsive image variants', async () => {
		const client = new InMemoryAssetManagerClient([demoAsset]);
		const editor = await TestEditor.create({ assetManager: { client } }, [AssetManager]);
		const editing = editor.plugins.get('AssetManagerEditing') as AssetManagerEditing;
		await editing.repository.refresh();

		editor.execute('insertAssetImage', { assetId: 'hero' });

		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/assets/hero/original.png" alt="Hero alt" srcset="/assets/hero/320.png 320w, /assets/hero/960.png 960w" sizes="(max-width: 800px) 100vw, 800px"></figure><p></p>',
		);
		await editor.destroy();
	});

	it('uploads an asset through the repository and inserts it by default', async () => {
		const client = new InMemoryAssetManagerClient();
		const editor = await TestEditor.create({ assetManager: { client } }, [AssetManager]);

		const asset = (await editor.execute('uploadAsset', {
			file: new File(['png'], 'upload.png', { type: 'image/png' }),
			category: 'uploads',
			alt: 'Uploaded image',
		})) as AssetRecord;

		expect(asset.category).toBe('uploads');
		expect(editor.getData()).toContain('alt="Uploaded image"');
		await editor.destroy();
	});

	it('renders categories/assets and emits insert selections from the browser view', async () => {
		const repository = new AssetRepository(new InMemoryAssetManagerClient([demoAsset]));
		await repository.refresh();
		const view = new AssetManagerView(repository);
		view.render();
		const seen: string[] = [];
		view.on('insert', (_info, event) => seen.push((event as { assetId: string }).assetId));

		view.element!.querySelector<HTMLButtonElement>('[data-asset-id="hero"]')!.click();

		expect(view.element!.querySelector('select')!.textContent).toContain('hero (1)');
		expect(seen).toEqual(['hero']);
		view.destroy();
	});
});
