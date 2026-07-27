// SPDX-License-Identifier: MIT

import { createStoredZip, type ZipEntryInput } from './zip.js';
import { parseHtmlFragment, type HtmlElement, type HtmlNode } from './htmlparser.js';
import type { WordExportInput } from './types.js';

interface RenderState {
	readonly media: MediaEntry[];
	readonly relationships: Relationship[];
	nextRelId: number;
	nextImageId: number;
}

interface MediaEntry {
	readonly path: string;
	readonly data: Uint8Array;
	readonly contentType: string;
}

interface Relationship {
	readonly id: string;
	readonly type: string;
	readonly target: string;
}

interface InlineStyle {
	readonly bold?: boolean;
	readonly italic?: boolean;
}

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const REL_OFFICE_DOCUMENT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
const REL_STYLES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles';
const REL_NUMBERING = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering';
const REL_IMAGE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';

export function createWordDocx(input: WordExportInput): Uint8Array {
	const root = parseHtmlFragment(input.html);
	const state: RenderState = {
		media: [],
		relationships: [
			{ id: 'rStyles', type: REL_STYLES, target: 'styles.xml' },
			{ id: 'rNumbering', type: REL_NUMBERING, target: 'numbering.xml' },
		],
		nextRelId: 1,
		nextImageId: 1,
	};
	const body = renderBlockChildren(root.children, state).join('') || paragraphXml([runXml('')]);
	const entries: ZipEntryInput[] = [
		{ path: '[Content_Types].xml', data: contentTypesXml(state.media) },
		{ path: '_rels/.rels', data: rootRelsXml() },
		{ path: 'docProps/core.xml', data: corePropsXml(input.title, input.creator) },
		{ path: 'word/document.xml', data: documentXml(body) },
		{ path: 'word/styles.xml', data: stylesXml() },
		{ path: 'word/numbering.xml', data: numberingXml() },
		{ path: 'word/_rels/document.xml.rels', data: documentRelsXml(state.relationships) },
		...state.media.map(media => ({ path: `word/${media.path}`, data: media.data })),
	];
	return createStoredZip(entries);
}

function renderBlockChildren(nodes: readonly HtmlNode[], state: RenderState): string[] {
	const out: string[] = [];
	for (const node of nodes) {
		if (node.type === 'text') {
			if (node.text.trim()) out.push(paragraphXml([runXml(node.text)]));
			continue;
		}
		if (node.name === 'p') out.push(paragraphXml(renderInlineChildren(node.children, state, {})));
		else if (/^h[1-6]$/u.test(node.name))
			out.push(paragraphXml(renderInlineChildren(node.children, state, {}), `Heading${node.name.slice(1)}`));
		else if (node.name === 'ul' || node.name === 'ol') out.push(...renderList(node, state));
		else if (node.name === 'table') out.push(renderTable(node, state));
		else if (node.name === 'img') out.push(paragraphXml(renderInlineChildren([node], state, {})));
		else out.push(...renderBlockChildren(node.children, state));
	}
	return out;
}

function renderList(list: HtmlElement, state: RenderState): string[] {
	const numId = list.name === 'ol' ? '2' : '1';
	return elementChildren(list, 'li').map(item =>
		paragraphXml(renderInlineChildren(item.children, state, {}), undefined, numId),
	);
}

function renderTable(table: HtmlElement, state: RenderState): string {
	const rows = elementChildren(table, 'tr');
	const rowXml = rows.map(row => {
		const cells = row.children.filter(
			(child): child is HtmlElement => child.type === 'element' && (child.name === 'td' || child.name === 'th'),
		);
		return `<w:tr>${cells.map(cell => tableCellXml(cell, state)).join('')}</w:tr>`;
	});
	return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>${rowXml.join('')}</w:tbl>`;
}

function tableCellXml(cell: HtmlElement, state: RenderState): string {
	const blocks = renderBlockChildren(cell.children, state);
	const content = blocks.length ? blocks.join('') : paragraphXml(renderInlineChildren(cell.children, state, {}));
	return `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${content}</w:tc>`;
}

function renderInlineChildren(nodes: readonly HtmlNode[], state: RenderState, style: InlineStyle): string[] {
	const runs: string[] = [];
	for (const node of nodes) {
		if (node.type === 'text') {
			runs.push(runXml(node.text, style));
			continue;
		}
		if (node.name === 'br') runs.push('<w:r><w:br/></w:r>');
		else if (node.name === 'strong' || node.name === 'b')
			runs.push(...renderInlineChildren(node.children, state, { ...style, bold: true }));
		else if (node.name === 'em' || node.name === 'i')
			runs.push(...renderInlineChildren(node.children, state, { ...style, italic: true }));
		else if (node.name === 'img') runs.push(renderImageRun(node, state));
		else if (node.name === 'ul' || node.name === 'ol' || node.name === 'table') continue;
		else runs.push(...renderInlineChildren(node.children, state, style));
	}
	return runs.length ? runs : [runXml('', style)];
}

function renderImageRun(image: HtmlElement, state: RenderState): string {
	const src = image.attributes.src;
	const media = src ? addImage(src, state) : null;
	if (!media) return runXml(image.attributes.alt ?? '[image]');
	const alt = xmlAttr(image.attributes.alt ?? 'Image');
	return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="3048000" cy="1905000"/><wp:docPr id="${state.nextImageId}" name="${alt}" descr="${alt}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${state.nextImageId++}" name="${alt}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${media.relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="3048000" cy="1905000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

function addImage(src: string, state: RenderState): { relId: string } | null {
	const decoded = decodeDataImage(src);
	if (!decoded) return null;
	const extension = extensionForContentType(decoded.contentType);
	const fileName = `image${state.media.length + 1}.${extension}`;
	const relId = `rId${state.nextRelId++}`;
	state.media.push({ path: `media/${fileName}`, data: decoded.data, contentType: decoded.contentType });
	state.relationships.push({ id: relId, type: REL_IMAGE, target: `media/${fileName}` });
	return { relId };
}

function decodeDataImage(src: string): { contentType: string; data: Uint8Array } | null {
	const match = /^data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([A-Za-z0-9+/=\s]+)$/iu.exec(src.trim());
	if (!match) return null;
	return {
		contentType: match[1]!.toLowerCase().replace('image/jpg', 'image/jpeg'),
		data: Buffer.from(match[2]!, 'base64'),
	};
}

function extensionForContentType(contentType: string): string {
	if (contentType === 'image/jpeg') return 'jpg';
	return contentType.replace(/^image\//u, '');
}

function paragraphXml(runs: readonly string[], style?: string, numId?: string): string {
	const styleXml = style ? `<w:pStyle w:val="${xmlAttr(style)}"/>` : '';
	const numXml = numId ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr>` : '';
	const props = styleXml || numXml ? `<w:pPr>${styleXml}${numXml}</w:pPr>` : '';
	return `<w:p>${props}${runs.join('')}</w:p>`;
}

function runXml(text: string, style: InlineStyle = {}): string {
	const props =
		style.bold || style.italic ? `<w:rPr>${style.bold ? '<w:b/>' : ''}${style.italic ? '<w:i/>' : ''}</w:rPr>` : '';
	return `<w:r>${props}<w:t xml:space="preserve">${xmlText(text)}</w:t></w:r>`;
}

function elementChildren(parent: HtmlElement, name: string): HtmlElement[] {
	const direct = parent.children.filter(
		(child): child is HtmlElement => child.type === 'element' && child.name === name,
	);
	if (direct.length) return direct;
	return parent.children.flatMap(child => (child.type === 'element' ? elementChildren(child, name) : []));
}

function documentXml(body: string): string {
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

function contentTypesXml(media: readonly MediaEntry[]): string {
	const mediaDefaults = [...new Set(media.map(item => extensionForContentType(item.contentType)))].map(ext => {
		const contentType = media.find(item => extensionForContentType(item.contentType) === ext)!.contentType;
		return `<Default Extension="${xmlAttr(ext)}" ContentType="${xmlAttr(contentType)}"/>`;
	});
	return `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${mediaDefaults.join('')}<Override PartName="/word/document.xml" ContentType="${DOCX_MIME}"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
}

function rootRelsXml(): string {
	return `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL_OFFICE_DOCUMENT}" Target="word/document.xml"/></Relationships>`;
}

function documentRelsXml(rels: readonly Relationship[]): string {
	return `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.map(rel => `<Relationship Id="${xmlAttr(rel.id)}" Type="${xmlAttr(rel.type)}" Target="${xmlAttr(rel.target)}"/>`).join('')}</Relationships>`;
}

function stylesXml(): string {
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;
}

function numberingXml(): string {
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num></w:numbering>`;
}

function corePropsXml(title = 'Exported document', creator = 'Editor Clone'): string {
	const now = new Date(0).toISOString();
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlText(title)}</dc:title><dc:creator>${xmlText(creator)}</dc:creator><cp:lastModifiedBy>${xmlText(creator)}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
}

function xmlText(value: string): string {
	return value
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu, '')
		.replace(/&/gu, '&amp;')
		.replace(/</gu, '&lt;')
		.replace(/>/gu, '&gt;');
}

function xmlAttr(value: string): string {
	return xmlText(value).replace(/"/gu, '&quot;');
}
