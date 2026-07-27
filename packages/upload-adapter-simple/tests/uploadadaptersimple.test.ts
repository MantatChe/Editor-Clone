// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Image } from '../../image/dist/index.js';
import {
	SimpleImageUploadAdapter,
	SimpleUploadAdapter,
	createSimpleUploadAdapterFactory,
	isSimpleUploadAdapterFactory,
	normalizeSimpleUploadResponse,
	type SimpleUploadResult,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

interface MockXhrResponse {
	readonly status?: number;
	readonly responseText?: string;
	readonly progress?: readonly { readonly loaded: number; readonly total: number }[];
	readonly error?: boolean;
}

interface MockXhrRequest {
	readonly method: string;
	readonly url: string;
	readonly async: boolean;
	readonly headers: Record<string, string>;
	readonly withCredentials: boolean;
	readonly body: XMLHttpRequestBodyInit | Document | null;
}

type Listener = (event: Event | ProgressEvent) => void;

class MockUploadTarget {
	private readonly _listeners = new Map<string, Listener[]>();

	addEventListener(type: string, listener: Listener): void {
		this._listeners.set(type, [...(this._listeners.get(type) ?? []), listener]);
	}

	dispatch(type: string, event: Event | ProgressEvent): void {
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}
}

class MockXMLHttpRequest {
	static responses: MockXhrResponse[] = [];
	static requests: MockXhrRequest[] = [];

	readonly upload = new MockUploadTarget();
	readonly headers: Record<string, string> = {};
	responseText = '';
	response: unknown = '';
	responseType: XMLHttpRequestResponseType = '';
	status = 0;
	withCredentials = false;
	private _method = '';
	private _url = '';
	private _async = true;
	private _aborted = false;
	private readonly _listeners = new Map<string, Listener[]>();

	static reset(responses: MockXhrResponse[]): void {
		MockXMLHttpRequest.responses = [...responses];
		MockXMLHttpRequest.requests = [];
	}

	open(method: string, url: string, async = true): void {
		this._method = method;
		this._url = url;
		this._async = async;
	}

	setRequestHeader(header: string, value: string): void {
		this.headers[header] = value;
	}

	addEventListener(type: string, listener: Listener): void {
		this._listeners.set(type, [...(this._listeners.get(type) ?? []), listener]);
	}

	send(body: XMLHttpRequestBodyInit | Document | null): void {
		MockXMLHttpRequest.requests.push({
			method: this._method,
			url: this._url,
			async: this._async,
			headers: { ...this.headers },
			withCredentials: this.withCredentials,
			body,
		});
		const response = MockXMLHttpRequest.responses.shift() ?? { status: 200, responseText: '{"default":"/ok.png"}' };
		queueMicrotask(() => {
			if (this._aborted) return;
			for (const item of response.progress ?? []) {
				this.upload.dispatch(
					'progress',
					new ProgressEvent('progress', { lengthComputable: true, loaded: item.loaded, total: item.total }),
				);
			}
			if (response.error) {
				this._dispatch('error', new Event('error'));
				return;
			}
			this.status = response.status ?? 200;
			this.responseText = response.responseText ?? '{"default":"/ok.png"}';
			this.response = this.responseText;
			this._dispatch('load', new Event('load'));
		});
	}

	abort(): void {
		this._aborted = true;
		this._dispatch('abort', new Event('abort'));
	}

	private _dispatch(type: string, event: Event): void {
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}
}

function pngFile(contents = 'png'): File {
	return new File([contents], 'tiny-pixel.png', { type: 'image/png' });
}

function installMockXhr(...responses: MockXhrResponse[]): typeof MockXMLHttpRequest {
	MockXMLHttpRequest.reset(responses);
	vi.stubGlobal('XMLHttpRequest', MockXMLHttpRequest);
	return MockXMLHttpRequest;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('SimpleUploadAdapter', () => {
	it('posts multipart/form-data to the configured URL and saves the default response URL', async () => {
		const Xhr = installMockXhr({
			status: 201,
			responseText: JSON.stringify({ default: '/uploads/tiny.png', '800': '/uploads/tiny-800.png' }),
			progress: [{ loaded: 5, total: 10 }],
		});
		const editor = await TestEditor.create({
			simpleUploadAdapter: {
				uploadUrl: '/api/upload',
				fieldName: 'asset',
				headers: { 'X-CSRF': 'token' },
				withCredentials: true,
				extraFormData: { folder: 'articles' },
			},
		});

		const result = (await editor.execute('uploadImage', {
			file: pngFile(),
			alt: 'Tiny pixel',
		})) as SimpleUploadResult;

		expect(result.src).toBe('/uploads/tiny.png');
		expect(result.urls['800']).toBe('/uploads/tiny-800.png');
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/uploads/tiny.png" alt="Tiny pixel"></figure><p></p>',
		);
		expect(Xhr.requests).toHaveLength(1);
		const request = Xhr.requests[0]!;
		expect(request.method).toBe('POST');
		expect(request.url).toBe('/api/upload');
		expect(request.headers).toEqual({ 'X-CSRF': 'token' });
		expect(request.withCredentials).toBe(true);
		expect(request.body).toBeInstanceOf(FormData);
		const form = request.body as FormData;
		expect(form.get('asset')).toBeInstanceOf(File);
		expect(form.get('folder')).toBe('articles');
		await editor.destroy();
	});

	it('row 14040 / reference-editor#15693: resolves callback header values at upload time', async () => {
		const Xhr = installMockXhr({
			status: 200,
			responseText: JSON.stringify({ default: '/uploads/dynamic-token.png' }),
		});
		let token = 'token-1';
		const editor = await TestEditor.create({
			simpleUploadAdapter: {
				uploadUrl: '/api/upload',
				headers: {
					'X-Auth': () => token,
					'X-Async-Auth': async () => `${token}-async`,
				},
			},
		});

		token = 'token-2';
		await editor.execute('uploadImage', { file: pngFile('dynamic') });

		expect(Xhr.requests[0]?.headers).toEqual({
			'X-Auth': 'token-2',
			'X-Async-Auth': 'token-2-async',
		});
		await editor.destroy();
	});

	it('row 9913 / reference-editor#9565: accepts the legacy simple-upload { url } response as the image src', async () => {
		installMockXhr({
			status: 200,
			responseText: JSON.stringify({ url: '/uploads/legacy-url.png' }),
		});
		const editor = await TestEditor.create({
			simpleUploadAdapter: {
				uploadUrl: '/api/upload',
			},
		});

		const result = (await editor.execute('uploadImage', {
			file: pngFile(),
			alt: 'Legacy url response',
		})) as SimpleUploadResult;

		expect(result.src).toBe('/uploads/legacy-url.png');
		expect(result.urls.default).toBe('/uploads/legacy-url.png');
		expect(result.urls.url).toBe('/uploads/legacy-url.png');
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/uploads/legacy-url.png" alt="Legacy url response"></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 28000 / tinymce#5676: accepts upload responses that expose the URL as location', async () => {
		installMockXhr({
			status: 200,
			responseText: JSON.stringify({ code: 200, location: '/upload/textarea/1.png' }),
		});
		const editor = await TestEditor.create({
			simpleUploadAdapter: {
				uploadUrl: '/api/upload',
			},
		});

		const result = (await editor.execute('uploadImage', {
			file: pngFile('location'),
			alt: 'Location response',
		})) as SimpleUploadResult;

		expect(result.src).toBe('/upload/textarea/1.png');
		expect(result.urls.default).toBe('/upload/textarea/1.png');
		expect(result.urls.location).toBe('/upload/textarea/1.png');
		expect(editor.getData()).toBe(
			'<figure class="image"><img src="/upload/textarea/1.png" alt="Location response"></figure><p></p>',
		);
		await editor.destroy();
	});

	it('row 12965 / reference-editor#14013: uploads pasted SVG files when explicitly allowed', async () => {
		const Xhr = installMockXhr({ responseText: JSON.stringify({ default: '/uploads/icon.svg' }) });
		const editor = await TestEditor.create({
			simpleUploadAdapter: {
				uploadUrl: '/api/upload',
				allowedMimeTypes: ['image/svg+xml'],
			},
		});

		const result = (await editor.execute('uploadImage', {
			file: new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'icon.svg', { type: 'image/svg+xml' }),
			alt: 'Icon',
		})) as SimpleUploadResult;

		expect(result.src).toBe('/uploads/icon.svg');
		expect(Xhr.requests[0]?.body).toBeInstanceOf(FormData);
		expect(editor.getData()).toBe('<figure class="image"><img src="/uploads/icon.svg" alt="Icon"></figure><p></p>');
		await editor.destroy();
	});

	it('can be installed through an explicit factory without the plugin replacing it', async () => {
		const Xhr = installMockXhr({ responseText: JSON.stringify({ default: '/factory/tiny.png' }) });
		const factory = createSimpleUploadAdapterFactory({ uploadUrl: '/factory-upload' });
		expect(isSimpleUploadAdapterFactory(factory)).toBe(true);
		const editor = await TestEditor.create({ image: { upload: { adapter: factory } } }, [SimpleUploadAdapter]);

		const result = (await editor.execute('uploadImage', { file: pngFile('factory') })) as SimpleUploadResult;

		expect(result.src).toBe('/factory/tiny.png');
		expect(Xhr.requests[0]?.url).toBe('/factory-upload');
		await editor.destroy();
	});

	it('rejects competing upload adapters instead of silently overriding them', async () => {
		await expect(
			TestEditor.create({
				simpleUploadAdapter: { uploadUrl: '/upload' },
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

	it('row 13941 / reference-editor#15542: Image and SimpleUploadAdapter load together without duplicate plugin conflicts', async () => {
		const editor = await TestEditor.create({ simpleUploadAdapter: { uploadUrl: '/upload' } }, [
			Image,
			SimpleUploadAdapter,
		]);

		expect(editor.commands.get('uploadImage')).toBeTruthy();
		await editor.destroy();
	});

	it('fails fast when the upload URL is missing', async () => {
		await expect(TestEditor.create()).rejects.toThrow('requires simpleUploadAdapter.uploadUrl');
	});

	it('row 12973 / reference-editor#14024: removes the preview placeholder when the response has no default URL', async () => {
		installMockXhr({ responseText: JSON.stringify({ sizes: '/uploads/tiny.png' }) });
		const editor = await TestEditor.create({ simpleUploadAdapter: { uploadUrl: '/upload' } });
		const result = (await editor.execute('uploadImage', { file: pngFile() })) as null;

		expect(result).toBeNull();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('removes the preview placeholder and does not send oversized files', async () => {
		const Xhr = installMockXhr({ responseText: JSON.stringify({ default: '/uploads/tiny.png' }) });
		const editor = await TestEditor.create({ simpleUploadAdapter: { uploadUrl: '/upload', maxBytes: 2 } });
		const result = (await editor.execute('uploadImage', { file: pngFile('too-large') })) as null;

		expect(result).toBeNull();
		expect(Xhr.requests).toHaveLength(0);
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('supports aborting through the image upload context signal', async () => {
		const controller = new AbortController();
		controller.abort();
		const adapter = new SimpleImageUploadAdapter(
			{
				file: pngFile(),
				uploadId: 'u1',
				signal: controller.signal,
				update: vi.fn(),
			},
			{
				enabled: true,
				uploadUrl: '/upload',
				fieldName: 'upload',
				headers: {},
				withCredentials: false,
				maxBytes: 100,
				allowedMimeTypes: ['image/png'],
				extraFormData: {},
			},
		);

		await expect(adapter.upload()).rejects.toThrow('aborted');
	});

	it('normalizes the JSON response by rejecting unsafe URLs but preserving safe size keys', () => {
		expect(
			normalizeSimpleUploadResponse({
				default: 'https://cdn.example.test/image.png',
				'640': '/images/image-640.png',
				bad: 'javascript:alert(1)',
			}),
		).toEqual({ default: 'https://cdn.example.test/image.png', '640': '/images/image-640.png' });
	});
});
