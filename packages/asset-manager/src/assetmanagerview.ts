// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { AssetRepository } from './assetrepository.js';
import type { AssetRecord } from './types.js';

export interface AssetManagerRefreshEvent {
	readonly category?: string;
	readonly search?: string;
}

export interface AssetManagerInsertEvent {
	readonly assetId: string;
}

export interface AssetManagerUploadEvent {
	readonly file: File;
	readonly category?: string;
}

/** Searchable in-editor asset browser with category and upload controls. */
export default class AssetManagerView extends View {
	private _searchInput: HTMLInputElement | null = null;
	private _categorySelect: HTMLSelectElement | null = null;
	private _grid: HTMLElement | null = null;

	constructor(
		private readonly _repository: AssetRepository,
		readonly locale?: Locale,
	) {
		super();
		this.listenTo(this._repository, 'change:assets', () => this._renderAssets());
		this.listenTo(this._repository, 'change:categories', () => this._renderCategories());
	}

	override render(): void {
		super.render();
		this._renderCategories();
		this._renderAssets();
	}

	protected override createElement(): HTMLElement {
		const section = document.createElement('section');
		section.className = 'ck ck-asset-manager';
		section.setAttribute('aria-label', 'Asset manager');
		Object.assign(section.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.75rem',
			boxSizing: 'border-box',
			padding: '0.75rem',
			border: '1px solid #ccced1',
			borderRadius: '6px',
			background: '#fff',
			color: '#222',
			font: '13px/1.4 system-ui, sans-serif',
		});

		const title = document.createElement('h2');
		title.className = 'ck-asset-manager__title';
		title.textContent = 'Assets';
		Object.assign(title.style, { margin: '0', fontSize: '14px' });

		const controls = document.createElement('form');
		controls.className = 'ck-asset-manager__controls';
		Object.assign(controls.style, { display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.5rem' });
		this._searchInput = document.createElement('input');
		this._searchInput.type = 'search';
		this._searchInput.placeholder = 'Search assets';
		this._searchInput.setAttribute('aria-label', 'Search assets');
		this._categorySelect = document.createElement('select');
		this._categorySelect.setAttribute('aria-label', 'Asset category');
		controls.append(this._searchInput, this._categorySelect);
		controls.addEventListener('submit', event => {
			event.preventDefault();
			this._fireRefresh();
		});
		this._searchInput.addEventListener('input', () => this._fireRefresh());
		this._categorySelect.addEventListener('change', () => this._fireRefresh());

		const upload = document.createElement('input');
		upload.type = 'file';
		upload.accept = 'image/*';
		upload.className = 'ck-asset-manager__upload';
		upload.setAttribute('aria-label', 'Upload asset');
		upload.addEventListener('change', () => {
			const file = upload.files?.item(0);
			if (!file) return;
			this.fire('upload', { file, category: this._selectedCategory() } satisfies AssetManagerUploadEvent);
			upload.value = '';
		});

		this._grid = document.createElement('div');
		this._grid.className = 'ck-asset-manager__grid';
		Object.assign(this._grid.style, {
			display: 'grid',
			gridTemplateColumns: 'repeat(auto-fill, minmax(7rem, 1fr))',
			gap: '0.5rem',
		});

		section.append(title, controls, upload, this._grid);
		return section;
	}

	private _fireRefresh(): void {
		this.fire('refresh', {
			category: this._selectedCategory(),
			search: this._searchInput?.value.trim() || undefined,
		} satisfies AssetManagerRefreshEvent);
	}

	private _selectedCategory(): string | undefined {
		const value = this._categorySelect?.value.trim();
		return value || undefined;
	}

	private _renderCategories(): void {
		if (!this._categorySelect) return;
		const selected = this._categorySelect.value;
		while (this._categorySelect.firstChild) this._categorySelect.removeChild(this._categorySelect.firstChild);
		const all = document.createElement('option');
		all.value = '';
		all.textContent = 'All categories';
		this._categorySelect.append(all);
		for (const category of this._repository.categories) {
			const option = document.createElement('option');
			option.value = category.id;
			option.textContent =
				category.count === undefined ? category.label : `${category.label} (${category.count})`;
			this._categorySelect.append(option);
		}
		this._categorySelect.value = [...this._categorySelect.options].some(option => option.value === selected)
			? selected
			: '';
	}

	private _renderAssets(): void {
		if (!this._grid) return;
		while (this._grid.firstChild) this._grid.removeChild(this._grid.firstChild);
		const assets = this._repository.assets;
		if (assets.length === 0) {
			const empty = document.createElement('p');
			empty.className = 'ck-asset-manager__empty';
			empty.textContent = 'No assets found.';
			Object.assign(empty.style, { margin: '0', color: '#666' });
			this._grid.append(empty);
			return;
		}
		for (const asset of assets) this._grid.append(this._createAssetButton(asset));
	}

	private _createAssetButton(asset: AssetRecord): HTMLElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck-asset-manager__asset';
		button.setAttribute('data-asset-id', asset.id);
		button.setAttribute('aria-label', `Insert ${asset.name}`);
		Object.assign(button.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.35rem',
			padding: '0.35rem',
			border: '1px solid #e1e3e6',
			borderRadius: '6px',
			background: '#fff',
			cursor: 'pointer',
		});
		const img = document.createElement('img');
		img.src = asset.url;
		img.alt = asset.alt ?? asset.name;
		Object.assign(img.style, { width: '100%', height: '4rem', objectFit: 'cover', borderRadius: '4px' });
		const label = document.createElement('span');
		label.textContent = asset.name;
		button.append(img, label);
		button.addEventListener('click', () => {
			this.fire('insert', { assetId: asset.id } satisfies AssetManagerInsertEvent);
		});
		return button;
	}
}
