// PDF导出功能测试
import { describe, it, expect, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import {
	ExportPdf,
	ExportPdfCommand,
	HttpPdfExportClient,
	readExportPdfConfig,
	normalizeFilename,
	filenameFromDisposition,
	PDF_EXPORT_MIME_TYPE,
} from '@editor-clone/export-pdf';
import type { PdfExportClient, PdfExportRequest, PdfExportResult } from '@editor-clone/export-pdf';

// 模拟PdfExportClient，不实际发请求
class MockPdfExportClient implements PdfExportClient {
	lastRequest: PdfExportRequest | null = null;
	mockResult: PdfExportResult = {
		blob: new Blob(['fake pdf'], { type: PDF_EXPORT_MIME_TYPE }),
		filename: 'document.pdf',
		mimeType: PDF_EXPORT_MIME_TYPE,
	};

	async exportPdf(request: PdfExportRequest): Promise<PdfExportResult> {
		this.lastRequest = request;
		return this.mockResult;
	}
}

// 创建测试用编辑器
class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, ExportPdf],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('ExportPdf: PDF导出功能测试', () => {
	// === 1. 导出命令注册 ===
	it('ExportPdf 插件注册 exportPdf 命令', async () => {
		const mockClient = new MockPdfExportClient();
		const editor = await TestEditor.create({
			exportPdf: { client: mockClient },
		});
		expect(editor.commands.get('exportPdf')).toBeTruthy();
		await editor.destroy();
	});

	it('ExportPdf 插件名为 ExportPdf', () => {
		expect(ExportPdf.pluginName).toBe('ExportPdf');
	});

	// === 2. 不提供endpoint或client时抛出异常 ===
	it('ExportPdf 不提供endpoint和client时抛出错误', async () => {
		await expect(
			TestEditor.create({ exportPdf: {} }),
		).rejects.toThrow('ExportPdf requires exportPdf.endpoint or exportPdf.client');
	});

	// === 3. 导出配置读取 ===
	it('readExportPdfConfig 正确解析配置', () => {
		const config = readExportPdfConfig({
			filename: 'my-doc',
			title: 'My Document',
			creator: 'Test User',
			pageSize: 'A4',
			margins: 72,
			header: '<p>Header</p>',
			footer: '<p>Footer</p>',
			download: true,
		});
		expect(config.filename).toBe('my-doc');
		expect(config.title).toBe('My Document');
		expect(config.creator).toBe('Test User');
		expect(config.pageSize).toBe('A4');
		expect(config.margins).toBe(72);
		expect(config.header).toBe('<p>Header</p>');
		expect(config.footer).toBe('<p>Footer</p>');
		expect(config.download).toBe(true);
	});

	it('readExportPdfConfig 处理无效输入返回默认值', () => {
		const config = readExportPdfConfig(null);
		expect(config.filename).toBeUndefined();
		expect(config.download).toBe(false);
	});

	it('readExportPdfConfig 验证pageSize值', () => {
		expect(readExportPdfConfig({ pageSize: 'A4' }).pageSize).toBe('A4');
		expect(readExportPdfConfig({ pageSize: 'LETTER' }).pageSize).toBe('LETTER');
		expect(readExportPdfConfig({ pageSize: 'LEGAL' }).pageSize).toBe('LEGAL');
		expect(readExportPdfConfig({ pageSize: 'INVALID' }).pageSize).toBeUndefined();
	});

	it('readExportPdfConfig 验证margins对象', () => {
		const config = readExportPdfConfig({
			margins: { top: 36, right: 72, bottom: 36, left: 72 },
		});
		expect(config.margins).toEqual({ top: 36, right: 72, bottom: 36, left: 72 });
	});

	it('readExportPdfConfig 拒绝超出范围的margins', () => {
		const config = readExportPdfConfig({ margins: 999 });
		expect(config.margins).toBeUndefined();
	});

	// === 4. client接口调用 ===
	it('exportPdf 命令调用client.exportPdf并传递正确参数', async () => {
		const mockClient = new MockPdfExportClient();
		const editor = await TestEditor.create({
			exportPdf: {
				client: mockClient,
				title: 'Test Title',
				creator: 'Test Creator',
			},
		});
		editor.setData('<p>Hello PDF</p>');

		const result = await editor.execute('exportPdf', {}) as PdfExportResult;
		expect(result).toBeTruthy();
		expect(result.blob).toBeInstanceOf(Blob);
		expect(result.mimeType).toBe(PDF_EXPORT_MIME_TYPE);

		// 验证client收到的请求参数
		expect(mockClient.lastRequest).toBeTruthy();
		expect(mockClient.lastRequest!.html).toContain('Hello PDF');
		expect(mockClient.lastRequest!.title).toBe('Test Title');
		expect(mockClient.lastRequest!.creator).toBe('Test Creator');
		await editor.destroy();
	});

	it('exportPdf 命令选项覆盖配置', async () => {
		const mockClient = new MockPdfExportClient();
		const editor = await TestEditor.create({
			exportPdf: {
				client: mockClient,
				title: 'Default Title',
			},
		});
		editor.setData('<p>content</p>');

		await editor.execute('exportPdf', {
			title: 'Override Title',
			pageSize: 'LETTER',
		});

		expect(mockClient.lastRequest!.title).toBe('Override Title');
		expect(mockClient.lastRequest!.pageSize).toBe('LETTER');
		await editor.destroy();
	});

	it('exportPdf 命令可以传递自定义HTML', async () => {
		const mockClient = new MockPdfExportClient();
		const editor = await TestEditor.create({
			exportPdf: { client: mockClient },
		});

		await editor.execute('exportPdf', {
			html: '<h1>Custom HTML</h1>',
		});

		expect(mockClient.lastRequest!.html).toBe('<h1>Custom HTML</h1>');
		await editor.destroy();
	});

	// === 5. normalizeFilename ===
	it('normalizeFilename 添加.pdf后缀', () => {
		expect(normalizeFilename('document')).toBe('document.pdf');
	});

	it('normalizeFilename 不重复添加.pdf后缀', () => {
		expect(normalizeFilename('document.pdf')).toBe('document.pdf');
	});

	it('normalizeFilename 清理特殊字符', () => {
		const result = normalizeFilename('my<file>name');
		expect(result).not.toContain('<');
		expect(result).not.toContain('>');
		expect(result).toMatch(/\.pdf$/);
	});

	it('normalizeFilename 对空字符串返回默认名', () => {
		expect(normalizeFilename('')).toBe('document.pdf');
	});

	// === 6. filenameFromDisposition ===
	it('filenameFromDisposition 解析Content-Disposition头', () => {
		expect(filenameFromDisposition('attachment; filename="test.pdf"')).toBe('test.pdf');
	});

	it('filenameFromDisposition 解析UTF-8编码的filename', () => {
		const result = filenameFromDisposition("attachment; filename*=UTF-8''my%20doc.pdf");
		expect(result).toBeTruthy();
		expect(result).toMatch(/\.pdf$/);
	});

	it('filenameFromDisposition 对null返回null', () => {
		expect(filenameFromDisposition(null)).toBeNull();
	});

	// === 7. pageSize自定义尺寸 ===
	it('readExportPdfConfig 接受自定义pageSize数组', () => {
		const config = readExportPdfConfig({ pageSize: [612, 792] });
		expect(config.pageSize).toEqual([612, 792]);
	});

	it('readExportPdfConfig 拒绝尺寸过小的pageSize数组', () => {
		const config = readExportPdfConfig({ pageSize: [10, 10] });
		expect(config.pageSize).toBeUndefined();
	});

	// === 8. PDF_EXPORT_MIME_TYPE 常量 ===
	it('PDF_EXPORT_MIME_TYPE 值正确', () => {
		expect(PDF_EXPORT_MIME_TYPE).toBe('application/pdf');
	});
});
