// Word导入功能测试
import { describe, it, expect, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import {
	ImportWord,
	ImportWordCommand,
	HttpWordImportClient,
	readImportWordConfig,
	bytesToBase64,
	sourceToBytes,
	WORD_IMPORT_MIME_TYPE,
	HTML_IMPORT_MIME_TYPE,
} from '@editor-clone/import-word';
import type { WordImportClient, WordImportRequest, WordImportResult } from '@editor-clone/import-word';

// 模拟WordImportClient，不实际发请求
class MockWordImportClient implements WordImportClient {
	lastRequest: WordImportRequest | null = null;
	mockResult: WordImportResult = {
		html: '<p>Imported content</p>',
		filename: 'test.docx',
		mimeType: HTML_IMPORT_MIME_TYPE,
		messages: [],
	};

	async importWord(request: WordImportRequest): Promise<WordImportResult> {
		this.lastRequest = request;
		return this.mockResult;
	}
}

// 创建测试用编辑器
class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, ImportWord],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('ImportWord: Word导入功能测试', () => {
	// === 1. 导入命令注册 ===
	it('ImportWord 插件注册 importWord 命令', async () => {
		const mockClient = new MockWordImportClient();
		const editor = await TestEditor.create({
			importWord: { client: mockClient },
		});
		expect(editor.commands.get('importWord')).toBeTruthy();
		await editor.destroy();
	});

	it('ImportWord 插件名为 ImportWord', () => {
		expect(ImportWord.pluginName).toBe('ImportWord');
	});

	// === 2. 不提供endpoint或client时抛出异常 ===
	it('ImportWord 不提供endpoint和client时抛出错误', async () => {
		await expect(
			TestEditor.create({ importWord: {} }),
		).rejects.toThrow('ImportWord requires importWord.endpoint or importWord.client');
	});

	// === 3. client接口调用 ===
	it('importWord 命令调用client.importWord并传递file', async () => {
		const mockClient = new MockWordImportClient();
		const editor = await TestEditor.create({
			importWord: { client: mockClient },
		});

		const fileBlob = new Blob(['fake docx content'], { type: WORD_IMPORT_MIME_TYPE });
		const result = await editor.execute('importWord', { file: fileBlob }) as WordImportResult;

		expect(result).toBeTruthy();
		expect(result.html).toBe('<p>Imported content</p>');
		expect(result.mimeType).toBe(HTML_IMPORT_MIME_TYPE);
		expect(mockClient.lastRequest).toBeTruthy();
		await editor.destroy();
	});

	it('importWord 命令不带file时抛出错误', async () => {
		const mockClient = new MockWordImportClient();
		const editor = await TestEditor.create({
			importWord: { client: mockClient },
		});

		await expect(
			editor.execute('importWord', {}),
		).rejects.toThrow('ImportWordCommand requires a file option');
		await editor.destroy();
	});

	// === 4. HTML输出和应用 ===
	it('importWord apply=true 时自动设置编辑器内容', async () => {
		const mockClient = new MockWordImportClient();
		mockClient.mockResult = {
			html: '<p>New imported text</p>',
			mimeType: HTML_IMPORT_MIME_TYPE,
			messages: [],
		};
		const editor = await TestEditor.create({
			importWord: { client: mockClient, apply: true },
		});
		editor.setData('<p>original</p>');

		const fileBlob = new Blob(['content'], { type: WORD_IMPORT_MIME_TYPE });
		await editor.execute('importWord', { file: fileBlob });

		const data = editor.getData();
		expect(data).toContain('New imported text');
		await editor.destroy();
	});

	it('importWord apply=false 时不修改编辑器内容', async () => {
		const mockClient = new MockWordImportClient();
		const editor = await TestEditor.create({
			importWord: { client: mockClient, apply: false },
		});
		editor.setData('<p>original content</p>');

		const fileBlob = new Blob(['content'], { type: WORD_IMPORT_MIME_TYPE });
		await editor.execute('importWord', { file: fileBlob, apply: false });

		const data = editor.getData();
		expect(data).toContain('original content');
		await editor.destroy();
	});

	// === 5. 配置读取 ===
	it('readImportWordConfig 正确解析配置', () => {
		const config = readImportWordConfig({
			endpoint: 'https://api.example.com/import',
			apply: true,
			styleMap: ['p[style-name="Title"] => h1'],
			includeDefaultStyleMap: true,
			includeEmbeddedStyleMap: false,
			ignoreEmptyParagraphs: true,
		});
		expect(config.endpoint).toBe('https://api.example.com/import');
		expect(config.apply).toBe(true);
		expect(config.styleMap).toEqual(['p[style-name="Title"] => h1']);
		expect(config.includeDefaultStyleMap).toBe(true);
		expect(config.includeEmbeddedStyleMap).toBe(false);
		expect(config.ignoreEmptyParagraphs).toBe(true);
	});

	it('readImportWordConfig 处理无效输入返回默认值', () => {
		const config = readImportWordConfig(null);
		expect(config.endpoint).toBeUndefined();
		expect(config.apply).toBe(true);
		expect(config.styleMap).toBeUndefined();
	});

	it('readImportWordConfig 过滤空的styleMap条目', () => {
		const config = readImportWordConfig({
			styleMap: ['valid', '', '  ', 'also-valid'],
		});
		expect(config.styleMap).toEqual(['valid', 'also-valid']);
	});

	// === 6. bytesToBase64 ===
	it('bytesToBase64 正确转换字节数组为base64', () => {
		const bytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
		const result = bytesToBase64(bytes);
		expect(result).toBe(btoa('Hello'));
	});

	it('bytesToBase64 处理空数组', () => {
		const bytes = new Uint8Array([]);
		const result = bytesToBase64(bytes);
		expect(result).toBe('');
	});

	// === 7. sourceToBytes ===
	it('sourceToBytes 从Blob转换为Uint8Array', async () => {
		const blob = new Blob(['test data']);
		const bytes = await sourceToBytes(blob);
		expect(bytes).toBeInstanceOf(Uint8Array);
		expect(bytes.length).toBeGreaterThan(0);
	});

	it('sourceToBytes 从ArrayBuffer转换为Uint8Array', async () => {
		const buffer = new ArrayBuffer(4);
		new Uint8Array(buffer).set([1, 2, 3, 4]);
		const bytes = await sourceToBytes(buffer);
		expect(bytes).toBeInstanceOf(Uint8Array);
		expect(bytes.length).toBe(4);
	});

	it('sourceToBytes 从TypedArray转换为Uint8Array', async () => {
		const typedArray = new Uint8Array([10, 20, 30]);
		const bytes = await sourceToBytes(typedArray);
		expect(bytes).toBeInstanceOf(Uint8Array);
		expect(bytes.length).toBe(3);
	});

	// === 8. MIME类型常量 ===
	it('WORD_IMPORT_MIME_TYPE 值正确', () => {
		expect(WORD_IMPORT_MIME_TYPE).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
	});

	it('HTML_IMPORT_MIME_TYPE 值正确', () => {
		expect(HTML_IMPORT_MIME_TYPE).toBe('text/html');
	});

	// === 9. 传递styleMap配置到client ===
	it('importWord 命令将styleMap配置传递给client', async () => {
		const mockClient = new MockWordImportClient();
		const editor = await TestEditor.create({
			importWord: {
				client: mockClient,
				styleMap: ['p => div'],
			},
		});

		const fileBlob = new Blob(['content'], { type: WORD_IMPORT_MIME_TYPE });
		await editor.execute('importWord', { file: fileBlob });

		expect(mockClient.lastRequest!.styleMap).toEqual(['p => div']);
		await editor.destroy();
	});

	// === 10. 命令选项覆盖配置 ===
	it('importWord 命令选项可以覆盖配置的styleMap', async () => {
		const mockClient = new MockWordImportClient();
		const editor = await TestEditor.create({
			importWord: {
				client: mockClient,
				styleMap: ['default => rule'],
			},
		});

		const fileBlob = new Blob(['content'], { type: WORD_IMPORT_MIME_TYPE });
		await editor.execute('importWord', {
			file: fileBlob,
			styleMap: ['override => rule'],
		});

		expect(mockClient.lastRequest!.styleMap).toEqual(['override => rule']);
		await editor.destroy();
	});

	// === 11. 导入结果包含messages ===
	it('importWord 返回结果包含messages字段', async () => {
		const mockClient = new MockWordImportClient();
		mockClient.mockResult = {
			html: '<p>content</p>',
			mimeType: HTML_IMPORT_MIME_TYPE,
			messages: [{ type: 'warning', message: 'Some style was not supported' }],
		};
		const editor = await TestEditor.create({
			importWord: { client: mockClient },
		});

		const fileBlob = new Blob(['content'], { type: WORD_IMPORT_MIME_TYPE });
		const result = await editor.execute('importWord', { file: fileBlob }) as WordImportResult;

		expect(result.messages.length).toBe(1);
		expect(result.messages[0].type).toBe('warning');
		await editor.destroy();
	});

	// === 12. filename传递 ===
	it('importWord 命令传递filename到client', async () => {
		const mockClient = new MockWordImportClient();
		const editor = await TestEditor.create({
			importWord: { client: mockClient },
		});

		const fileBlob = new Blob(['content'], { type: WORD_IMPORT_MIME_TYPE });
		await editor.execute('importWord', {
			file: fileBlob,
			filename: 'my-document.docx',
		});

		expect(mockClient.lastRequest!.filename).toBe('my-document.docx');
		await editor.destroy();
	});
});
