// SPDX-License-Identifier: MIT

import { buildConfiguredCdnUrl, normalizeUploadcareLikeAsset } from './uploadcarelikeutils.js';
import type { NormalizedUploadcareLikeAdapterConfig } from './uploadcarelikeconfig.js';
import type {
	UploadcareLikeAsset,
	UploadcareLikePickerOptions,
	UploadcareLikeProvider,
	UploadcareLikeTransformation,
	UploadcareLikeUploadInput,
} from './types.js';

/** Reference HTTP provider for third-party-style image services. */
export class HttpUploadcareLikeProvider implements UploadcareLikeProvider {
	constructor(private readonly _config: NormalizedUploadcareLikeAdapterConfig) {}

	async uploadFile(input: UploadcareLikeUploadInput): Promise<UploadcareLikeAsset> {
		const apiBaseUrl = this._requireApiBaseUrl();
		const dataUrl = await readFileAsDataUrl(input.file);
		input.update({ loaded: 0, total: input.file.size, percent: 0 });
		const response = await fetchJson(new URL('files', apiBaseUrl), {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...this._config.headers },
			credentials: this._config.withCredentials ? 'include' : 'same-origin',
			signal: input.signal,
			body: JSON.stringify({
				publicKey: input.publicKey ?? this._config.publicKey,
				filename: input.file.name,
				mimeType: input.file.type,
				size: input.file.size,
				dataUrl,
			}),
		});
		const asset = readAssetPayload(response);
		if (!asset) throw new Error('Uploadcare-like upload response did not contain a valid asset');
		input.update({ loaded: input.file.size, total: input.file.size, percent: 100 });
		return asset;
	}

	async openPicker(options: UploadcareLikePickerOptions): Promise<UploadcareLikeAsset | null> {
		const apiBaseUrl = this._requireApiBaseUrl();
		const url = new URL('picker', apiBaseUrl);
		if (options.publicKey ?? this._config.publicKey)
			url.searchParams.set('publicKey', options.publicKey ?? this._config.publicKey!);
		const response = await fetchJson(url, {
			method: 'GET',
			headers: this._config.headers,
			credentials: this._config.withCredentials ? 'include' : 'same-origin',
			signal: options.signal,
		});
		return readAssetPayload(response);
	}

	buildCdnUrl(asset: UploadcareLikeAsset, transformation?: UploadcareLikeTransformation): string | null {
		return buildConfiguredCdnUrl(asset, transformation, this._config);
	}

	private _requireApiBaseUrl(): URL {
		if (!this._config.apiBaseUrl)
			throw new Error('UploadcareLikeAdapter requires uploadcareLikeAdapter.apiBaseUrl');
		return new URL(this._config.apiBaseUrl.endsWith('/') ? this._config.apiBaseUrl : `${this._config.apiBaseUrl}/`);
	}
}

export function readAssetPayload(raw: unknown): UploadcareLikeAsset | null {
	if (Array.isArray(raw)) return null;
	if (isRecord(raw)) {
		return (
			normalizeUploadcareLikeAsset(raw.asset) ??
			normalizeUploadcareLikeAsset(raw.file) ??
			normalizeUploadcareLikeAsset(raw.result) ??
			normalizeUploadcareLikeAsset(raw)
		);
	}
	return null;
}

async function fetchJson(url: URL, init: RequestInit): Promise<unknown> {
	const response = await fetch(url, init);
	if (!response.ok) throw new Error(`Uploadcare-like request failed with HTTP ${response.status}`);
	return response.json() as Promise<unknown>;
}

function readFileAsDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.addEventListener('load', () => resolve(String(reader.result ?? '')));
		reader.addEventListener('error', () => reject(new Error('Failed to read image file')));
		reader.readAsDataURL(file);
	});
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
