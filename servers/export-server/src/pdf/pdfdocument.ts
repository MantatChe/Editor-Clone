// SPDX-License-Identifier: MIT

import PDFDocument from 'pdfkit';
import { parseHtmlFragment, type HtmlElement, type HtmlNode } from '../word/htmlparser.js';
import type { PdfExportInput, PdfMargins, PdfPageSize } from './types.js';

interface PdfRenderOptions {
	readonly pageSize: PdfPageSize;
	readonly margins: Required<PdfMargins>;
	readonly title: string;
	readonly creator: string;
	readonly header?: string;
	readonly footer?: string;
}

interface TextRun {
	readonly text: string;
	readonly bold?: boolean;
	readonly italic?: boolean;
}

interface TextStyle {
	readonly bold?: boolean;
	readonly italic?: boolean;
}

interface ImageBlock {
	readonly alt: string;
	readonly data: Buffer;
}

type BlockSegment = TextRun | ImageBlock;

const PAGE_SIZES: Record<string, readonly [number, number]> = {
	A4: [595.28, 841.89],
	LETTER: [612, 792],
	LEGAL: [612, 1008],
};

export async function createPdfDocument(input: PdfExportInput): Promise<Uint8Array> {
	const options = normalizePdfOptions(input);
	const doc = new PDFDocument({
		size: normalizePageSize(options.pageSize),
		margins: options.margins,
		bufferPages: true,
		compress: false,
		info: {
			Title: options.title,
			Author: options.creator,
			Creator: 'Editor Clone export-server',
			Producer: 'Editor Clone export-server',
		},
	});
	const chunks: Buffer[] = [];
	const done = new Promise<Buffer>((resolve, reject) => {
		doc.on('data', (chunk: Buffer) => chunks.push(chunk));
		doc.on('error', reject);
		doc.on('end', () => resolve(Buffer.concat(chunks)));
	});

	renderDocument(doc, input.html, options);
	renderHeadersAndFooters(doc, options);
	doc.end();
	return new Uint8Array(await done);
}

function renderDocument(doc: PDFKit.PDFDocument, html: string, options: PdfRenderOptions): void {
	const root = parseHtmlFragment(html);
	for (const child of root.children) renderBlock(doc, child, options);
	if (doc.y <= options.margins.top) writeParagraph(doc, [{ text: '' }], 11, 4);
}

function renderBlock(doc: PDFKit.PDFDocument, node: HtmlNode, options: PdfRenderOptions): void {
	if (node.type === 'text') {
		if (node.text.trim()) writeParagraph(doc, [{ text: node.text }], 11, 6);
		return;
	}
	if (node.name === 'p') writeParagraph(doc, collectInlineSegments(node.children, {}), 11, 8);
	else if (/^h[1-6]$/u.test(node.name))
		writeParagraph(doc, collectInlineSegments(node.children, { bold: true }), headingSize(node.name), 10);
	else if (node.name === 'ul' || node.name === 'ol') renderList(doc, node);
	else if (node.name === 'table') renderTable(doc, node, options);
	else if (node.name === 'img')
		renderSegments(doc, [imageSegment(node) ?? { text: node.attributes.alt ?? '[image]' }], 11);
	else node.children.forEach(child => renderBlock(doc, child, options));
}

function renderList(doc: PDFKit.PDFDocument, list: HtmlElement): void {
	const ordered = list.name === 'ol';
	elementChildren(list, 'li').forEach((item, index) => {
		const prefix = ordered ? `${index + 1}. ` : '• ';
		writeParagraph(doc, [{ text: prefix, bold: ordered }, ...collectInlineSegments(item.children, {})], 11, 4, 18);
	});
	doc.moveDown(0.35);
}

function renderTable(doc: PDFKit.PDFDocument, table: HtmlElement, options: PdfRenderOptions): void {
	const rows = elementChildren(table, 'tr');
	if (!rows.length) return;
	const pageWidth = doc.page.width - options.margins.left - options.margins.right;
	const maxColumns = Math.max(...rows.map(row => tableCells(row).length), 1);
	const columnWidth = pageWidth / maxColumns;
	const rowHeight = 34;
	ensureSpace(doc, rowHeight + 8);
	for (const row of rows) {
		const cells = tableCells(row);
		ensureSpace(doc, rowHeight + 2);
		const startX = doc.x;
		const startY = doc.y;
		cells.forEach((cell, column) => {
			const x = startX + column * columnWidth;
			doc.rect(x, startY, columnWidth, rowHeight).stroke('#444444');
			const runs = collectInlineSegments(cell.children, { bold: cell.name === 'th' });
			drawRunsAt(doc, runs, x + 5, startY + 7, columnWidth - 10, 10);
		});
		doc.y = startY + rowHeight;
	}
	doc.moveDown(0.6);
}

function writeParagraph(
	doc: PDFKit.PDFDocument,
	segments: readonly BlockSegment[],
	size: number,
	after: number,
	indent = 0,
): void {
	ensureSpace(doc, size * 2.3);
	if (indent) doc.x += indent;
	renderSegments(doc, segments, size);
	if (indent) doc.x -= indent;
	doc.moveDown(after / size);
}

function renderSegments(doc: PDFKit.PDFDocument, segments: readonly BlockSegment[], size: number): void {
	const textRuns = segments.filter(isTextRun);
	const images = segments.filter(isImageBlock);
	if (textRuns.length) drawContinuedRuns(doc, textRuns, size);
	for (const image of images) drawImageBlock(doc, image);
}

function drawContinuedRuns(doc: PDFKit.PDFDocument, runs: readonly TextRun[], size: number): void {
	const nonEmpty = runs.filter(run => run.text.length > 0);
	if (!nonEmpty.length) {
		doc.font('Helvetica').fontSize(size).text('');
		return;
	}
	nonEmpty.forEach((run, index) => {
		doc.font(fontFor(run))
			.fontSize(size)
			.text(run.text, { continued: index < nonEmpty.length - 1 });
	});
}

function drawRunsAt(
	doc: PDFKit.PDFDocument,
	segments: readonly BlockSegment[],
	x: number,
	y: number,
	width: number,
	size: number,
): void {
	const runs = segments.filter(isTextRun);
	if (!runs.length) return;
	doc.save();
	runs.forEach((run, index) => {
		doc.font(fontFor(run))
			.fontSize(size)
			.text(run.text, index === 0 ? x : undefined, index === 0 ? y : undefined, {
				width,
				continued: index < runs.length - 1,
			});
	});
	doc.restore();
}

function drawImageBlock(doc: PDFKit.PDFDocument, image: ImageBlock): void {
	ensureSpace(doc, 130);
	try {
		doc.image(image.data, { fit: [260, 120], align: 'center' });
	} catch {
		doc.font('Helvetica-Oblique')
			.fontSize(10)
			.text(image.alt || '[image]');
	}
	doc.moveDown(0.5);
}

function renderHeadersAndFooters(doc: PDFKit.PDFDocument, options: PdfRenderOptions): void {
	if (!options.header && !options.footer) return;
	const range = doc.bufferedPageRange();
	for (let index = range.start; index < range.start + range.count; index++) {
		doc.switchToPage(index);
		doc.save();
		doc.font('Helvetica').fontSize(9).fillColor('#555555');
		if (options.header) {
			doc.text(options.header, options.margins.left, Math.max(18, options.margins.top / 2), {
				width: doc.page.width - options.margins.left - options.margins.right,
				align: 'center',
				lineBreak: false,
			});
		}
		if (options.footer) {
			const bottomMargin = doc.page.margins.bottom;
			try {
				// PDFKit treats text inside the bottom margin as overflowing flow content and
				// otherwise appends a page while a footer is being painted.
				doc.page.margins.bottom = 0;
				doc.text(
					options.footer,
					options.margins.left,
					doc.page.height - Math.max(24, options.margins.bottom / 2),
					{
						width: doc.page.width - options.margins.left - options.margins.right,
						align: 'center',
						lineBreak: false,
					},
				);
			} finally {
				doc.page.margins.bottom = bottomMargin;
			}
		}
		doc.restore();
	}
}

function collectInlineSegments(nodes: readonly HtmlNode[], style: TextStyle): BlockSegment[] {
	const segments: BlockSegment[] = [];
	for (const node of nodes) {
		if (node.type === 'text') {
			segments.push({ text: node.text, ...style });
			continue;
		}
		if (node.name === 'br') segments.push({ text: '\n', ...style });
		else if (node.name === 'strong' || node.name === 'b')
			segments.push(...collectInlineSegments(node.children, { ...style, bold: true }));
		else if (node.name === 'em' || node.name === 'i')
			segments.push(...collectInlineSegments(node.children, { ...style, italic: true }));
		else if (node.name === 'img') {
			const image = imageSegment(node);
			segments.push(image ?? { text: node.attributes.alt ?? '[image]', ...style });
		} else if (node.name === 'ul' || node.name === 'ol' || node.name === 'table') continue;
		else segments.push(...collectInlineSegments(node.children, style));
	}
	return segments.length ? segments : [{ text: '', ...style }];
}

function imageSegment(image: HtmlElement): ImageBlock | null {
	const decoded = decodeDataImage(image.attributes.src ?? '');
	if (!decoded) return null;
	return { alt: image.attributes.alt ?? 'Image', data: Buffer.from(decoded) };
}

function decodeDataImage(src: string): Uint8Array | null {
	const match = /^data:image\/(?:png|jpeg|jpg);base64,([A-Za-z0-9+/=\s]+)$/iu.exec(src.trim());
	return match?.[1] ? Buffer.from(match[1], 'base64') : null;
}

function normalizePdfOptions(input: PdfExportInput): PdfRenderOptions {
	return {
		pageSize: normalizeInputPageSize(input.pageSize),
		margins: normalizeInputMargins(input.margins),
		title: normalizeMetadata(input.title ?? 'Exported document'),
		creator: normalizeMetadata(input.creator ?? 'Editor Clone'),
		header: normalizeOptionalText(input.header),
		footer: normalizeOptionalText(input.footer),
	};
}

function normalizeInputPageSize(value: PdfExportInput['pageSize']): PdfPageSize {
	if (value === 'A4' || value === 'LETTER' || value === 'LEGAL') return value;
	if (
		Array.isArray(value) &&
		value.length === 2 &&
		value.every(item => Number.isFinite(item) && item >= 144 && item <= 2880)
	)
		return [value[0], value[1]];
	return 'A4';
}

function normalizePageSize(value: PdfPageSize): string | [number, number] {
	if (typeof value === 'string') {
		const size = PAGE_SIZES[value] ?? PAGE_SIZES.A4!;
		return [size[0], size[1]];
	}
	return [value[0], value[1]];
}

function normalizeInputMargins(value: PdfExportInput['margins']): Required<PdfMargins> {
	if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 720) {
		return { top: value, right: value, bottom: value, left: value };
	}
	const fallback = { top: 72, right: 72, bottom: 72, left: 72 };
	if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
	return {
		top: normalizeMargin(value.top, fallback.top),
		right: normalizeMargin(value.right, fallback.right),
		bottom: normalizeMargin(value.bottom, fallback.bottom),
		left: normalizeMargin(value.left, fallback.left),
	};
}

function normalizeMargin(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 720 ? value : fallback;
}

function normalizeMetadata(value: string): string {
	return normalizeOptionalText(value) ?? 'Editor Clone';
}

function normalizeOptionalText(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const text = value.replace(/[\u0000-\u001f\u007f]/gu, '').trim();
	return text ? text.slice(0, 200) : undefined;
}

function ensureSpace(doc: PDFKit.PDFDocument, height: number): void {
	if (doc.y + height > doc.page.height - doc.page.margins.bottom) doc.addPage();
}

function headingSize(name: string): number {
	const level = Number(name.slice(1));
	return Math.max(13, 24 - level * 2);
}

function fontFor(run: TextRun): string {
	if (run.bold && run.italic) return 'Helvetica-BoldOblique';
	if (run.bold) return 'Helvetica-Bold';
	if (run.italic) return 'Helvetica-Oblique';
	return 'Helvetica';
}

function elementChildren(parent: HtmlElement, name: string): HtmlElement[] {
	const direct = parent.children.filter(
		(child): child is HtmlElement => child.type === 'element' && child.name === name,
	);
	if (direct.length) return direct;
	return parent.children.flatMap(child => (child.type === 'element' ? elementChildren(child, name) : []));
}

function tableCells(row: HtmlElement): HtmlElement[] {
	return row.children.filter(
		(child): child is HtmlElement => child.type === 'element' && (child.name === 'td' || child.name === 'th'),
	);
}

function isTextRun(segment: BlockSegment): segment is TextRun {
	return 'text' in segment;
}

function isImageBlock(segment: BlockSegment): segment is ImageBlock {
	return 'data' in segment;
}
