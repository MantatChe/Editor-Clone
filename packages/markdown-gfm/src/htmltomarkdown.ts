// SPDX-License-Identifier: MIT

const MATH_VIEW_ATTRIBUTE = 'data-editor-clone-math';
const MATH_SOURCE_DATA_ATTRIBUTE = 'data-editor-clone-math-source';

const HEADING_PREFIXES = ['', '#', '##', '###', '####', '#####', '######'] as const;

/** Serializes editor HTML output to GFM Markdown. */
export function htmlToMarkdown(html: string): string {
	if (!html.trim()) return '';
	if (typeof globalThis.DOMParser !== 'function') return html;

	const document = new globalThis.DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const blocks: Array<{ readonly node: Node; readonly markdown: string }> = [];

	for (const child of document.body.childNodes) {
		const markdown = serializeBlockNode(child);
		if (markdown.trim() !== '' || isIntentionalEmptyParagraph(child)) blocks.push({ node: child, markdown });
	}

	return joinMarkdownBlocks(blocks).trim();
}

function joinMarkdownBlocks(blocks: ReadonlyArray<{ readonly node: Node; readonly markdown: string }>): string {
	if (blocks.length === 0) return '';
	let output = blocks[0]!.markdown;
	for (let index = 1; index < blocks.length; index++) {
		const previous = blocks[index - 1]!;
		const current = blocks[index]!;
		output += markdownBlockSeparator(previous, current) + current.markdown;
	}
	return output;
}

function markdownBlockSeparator(
	previous: { readonly node: Node; readonly markdown: string },
	current: { readonly node: Node; readonly markdown: string },
): string {
	return isPlainParagraphMarkdown(previous) && isPlainParagraphMarkdown(current) ? '\n' : '\n\n';
}

function isPlainParagraphMarkdown(entry: { readonly node: Node; readonly markdown: string }): boolean {
	if (entry.node.nodeType !== Node.ELEMENT_NODE) return false;
	const element = entry.node as Element;
	if (element.tagName.toLowerCase() !== 'p') return false;
	const markdown = entry.markdown;
	return markdown.trim() !== '' && !markdown.includes('\n');
}

function serializeBlockNode(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) {
		const text = normalizeInlineText(node.textContent ?? '');
		return text.trim() ? text : '';
	}
	if (node.nodeType !== Node.ELEMENT_NODE) return '';

	const element = node as Element;
	const tag = element.tagName.toLowerCase();

	const footnoteSection = serializeFootnoteSection(element);
	if (footnoteSection) return footnoteSection;
	const admonitionType = readAdmonitionType(element);
	if (admonitionType) {
		return serializeAdmonition(element, admonitionType);
	}
	const mathBlock = serializeMathBlock(element);
	if (mathBlock) return mathBlock;
	const mediaEmbed = serializeMediaEmbed(element);
	if (mediaEmbed) return mediaEmbed;
	if (tag === 'details') {
		return serializeDetails(element);
	}

	if (tag === 'p') {
		return serializeInlineChildren(element);
	}
	if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
		const level = Number(tag.slice(1));
		const prefix = HEADING_PREFIXES[level] ?? '#'.repeat(level);
		const text = serializeInlineChildren(element);
		return text ? `${prefix} ${text}` : '';
	}
	if (tag === 'pre') {
		return serializePre(element);
	}
	if (tag === 'ul') {
		return serializeUnorderedList(element);
	}
	if (tag === 'ol') {
		return serializeOrderedList(element);
	}
	if (tag === 'table') {
		return serializeTable(element);
	}
	if (tag === 'blockquote') {
		const inner = serializeBlockChildren(element)
			.split('\n\n')
			.map(line => `> ${line}`)
			.join('\n');
		return inner;
	}
	if (tag === 'hr') {
		return '---';
	}

	return serializeInlineChildren(element);
}

function serializeDetails(element: Element): string {
	const summary = findDirectChildByTagName(element, 'summary');
	const summaryText = summary ? serializeInlineChildren(summary).trim() : 'Summary';
	const bodyBlocks: string[] = [];

	for (const child of element.childNodes) {
		if (child === summary) continue;
		const markdown = serializeBlockNode(child);
		if (markdown.trim() !== '' || isIntentionalEmptyParagraph(child)) bodyBlocks.push(markdown);
	}

	const header = `<details><summary>${summaryText || 'Summary'}</summary>`;
	const body = bodyBlocks.join('\n\n').trim();
	return body ? `${header}\n\n${body}\n</details>` : `${header}\n</details>`;
}

function findDirectChildByTagName(element: Element, tagName: string): Element | null {
	const normalized = tagName.toLowerCase();
	for (const child of element.children) {
		if (child.tagName.toLowerCase() === normalized) return child;
	}
	return null;
}

function serializeBlockChildren(element: Element): string {
	const blocks: string[] = [];
	for (const child of element.childNodes) {
		const markdown = serializeBlockNode(child);
		if (markdown.trim() !== '' || isIntentionalEmptyParagraph(child)) blocks.push(markdown);
	}
	return blocks.join('\n\n');
}

function isIntentionalEmptyParagraph(node: Node): boolean {
	if (node.nodeType !== Node.ELEMENT_NODE) return false;
	const element = node as Element;
	if (element.tagName.toLowerCase() !== 'p') return false;
	return (element.textContent ?? '').replace(/\u00a0/g, ' ').trim() === '' && element.children.length === 0;
}

function serializeAdmonition(element: Element, type: string): string {
	const title = findDirectAdmonitionTitle(element);
	const titleText = title ? serializeInlineChildren(title).replace(/^\s+|\s+$/g, '') : '';
	const bodyBlocks: string[] = [];
	for (const child of element.childNodes) {
		if (child === title) continue;
		const markdown = serializeBlockNode(child);
		if (markdown.trim() !== '') bodyBlocks.push(markdown);
	}
	const header = titleText ? `:::${type} ${titleText}` : `:::${type}`;
	const body = bodyBlocks.join('\n\n').trim();
	return body ? `${header}\n${body}\n:::` : `${header}\n:::`;
}

function findDirectAdmonitionTitle(element: Element): Element | null {
	for (const child of element.children) {
		if (child.classList.contains('admonition-title')) return child;
	}
	return null;
}

function readAdmonitionType(element: Element): string | null {
	const fromData = normalizeAdmonitionType(element.getAttribute('data-admonition-type'));
	if (fromData) return fromData;
	const classes = [...element.classList];
	if (!classes.includes('admonition') && !classes.includes('callout')) return null;
	for (const className of classes) {
		const match = className.match(/^admonition-([a-z0-9_-]+)$/i) ?? className.match(/^callout-([a-z0-9_-]+)$/i);
		const fromClass = normalizeAdmonitionType(match?.[1]);
		if (fromClass) return fromClass;
	}
	return 'note';
}

function normalizeAdmonitionType(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return /^[a-z][a-z0-9_-]{0,39}$/.test(normalized) ? normalized : null;
}

function serializeUnorderedList(list: Element): string {
	const isTodo = list.classList.contains('todo-list');
	const items: string[] = [];

	for (const item of list.querySelectorAll(':scope > li')) {
		if (isTodo) {
			items.push(serializeTodoListItem(item));
			continue;
		}
		const text = serializeListItemContent(item);
		items.push(text ? `- ${text}` : '-');
	}

	return items.join('\n');
}

function serializeOrderedList(list: Element): string {
	const items: string[] = [];
	let index = 1;
	for (const item of list.querySelectorAll(':scope > li')) {
		const text = serializeListItemContent(item);
		items.push(text ? `${index}. ${text}` : `${index}.`);
		index++;
	}
	return items.join('\n');
}

function serializeTodoListItem(item: Element): string {
	const input = item.querySelector(':scope label > input[type="checkbox"], :scope > input[type="checkbox"]');
	const checked = input?.hasAttribute('checked') ?? false;
	const marker = checked ? '- [x]' : '- [ ]';
	const label = item.querySelector(':scope label');
	const textSource = label ?? item;
	const text = serializeInlineChildren(textSource).replace(/^\s+|\s+$/g, '');
	return text ? `${marker} ${text}` : marker;
}

function serializeListItemContent(item: Element): string {
	const clone = item.cloneNode(true) as Element;
	for (const nestedList of clone.querySelectorAll(':scope > ul, :scope > ol')) {
		nestedList.remove();
	}
	return serializeInlineChildren(clone).replace(/^\s+|\s+$/g, '');
}

function serializeTable(table: Element): string {
	const rows = [...table.querySelectorAll('tr')];
	if (rows.length === 0) return '';
	if (!isGfmRepresentableTable(rows)) return table.outerHTML;

	const renderedRows = rows.map(row => {
		const cells = getDirectTableRowCells(row);
		const values = cells.map(cell => serializeTableCell(cell));
		return `| ${values.join(' | ')} |`;
	});

	if (renderedRows.length === 1) {
		const columnCount = getDirectTableRowCells(rows[0]!).length;
		renderedRows.push(`| ${Array.from({ length: columnCount }, () => '---').join(' | ')} |`);
	} else if (renderedRows.length > 1) {
		const columnCount = getDirectTableRowCells(rows[0]!).length;
		renderedRows.splice(1, 0, `| ${Array.from({ length: columnCount }, () => '---').join(' | ')} |`);
	}

	return renderedRows.join('\n');
}

function isGfmRepresentableTable(rows: ReadonlyArray<Element>): boolean {
	let columnCount: number | null = null;

	for (const row of rows) {
		const cells = getDirectTableRowCells(row);
		if (cells.length === 0) return false;
		if (cells.some(cell => !hasOnlyUnitTableSpans(cell))) return false;
		if (columnCount === null) {
			columnCount = cells.length;
			continue;
		}
		if (cells.length !== columnCount) return false;
	}

	return (columnCount ?? 0) > 0;
}

function getDirectTableRowCells(row: Element): Element[] {
	return [...row.children].filter(child => {
		const tag = child.tagName.toLowerCase();
		return tag === 'th' || tag === 'td';
	});
}

function hasOnlyUnitTableSpans(cell: Element): boolean {
	for (const name of ['colspan', 'rowspan'] as const) {
		const raw = cell.getAttribute(name);
		if (raw === null || raw.trim() === '' || raw.trim() === '1') continue;
		return false;
	}
	return true;
}

function serializeTableCell(cell: Element): string {
	return serializeInlineChildren(cell).replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
}

function serializePre(pre: Element): string {
	const code = pre.querySelector('code');
	const language = code ? readCodeLanguage(code) : '';
	const text = (code?.textContent ?? pre.textContent ?? '').replace(/\n$/, '');
	const fence = '```';
	return language ? `${fence}${language}\n${text}\n${fence}` : `${fence}\n${text}\n${fence}`;
}

function readCodeLanguage(code: Element): string {
	const cls = code.getAttribute('class') ?? '';
	const match = cls.match(/language-([\w-]+)/);
	return match?.[1] ?? '';
}

function serializeInlineChildren(element: Element | Node): string {
	let output = '';
	for (const child of element.childNodes) {
		output += serializeInlineNode(child);
	}
	return output;
}

function serializeInlineNode(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) {
		return normalizeInlineText(node.textContent ?? '');
	}
	if (node.nodeType !== Node.ELEMENT_NODE) return '';

	const element = node as Element;
	const tag = element.tagName.toLowerCase();

	const mathInline = serializeMathInline(element);
	if (mathInline) return mathInline;
	const footnoteReference = serializeFootnoteReference(element);
	if (footnoteReference) return footnoteReference;

	if (tag === 'strong' || tag === 'b') {
		const text = serializeInlineChildren(element);
		return wrapInlineMarkdown(text, '**');
	}
	if (tag === 'em' || tag === 'i') {
		const text = serializeInlineChildren(element);
		return wrapInlineMarkdown(text, '*');
	}
	if (tag === 'del' || tag === 's' || tag === 'strike') {
		const text = serializeInlineChildren(element);
		return wrapInlineMarkdown(text, '~~');
	}
	if (tag === 'code') {
		const text = element.textContent ?? '';
		return text.includes('`') ? `\`\` ${text} \`\`` : `\`${text}\``;
	}
	if (tag === 'a') {
		const href = element.getAttribute('href') ?? '';
		const text = serializeInlineChildren(element) || href;
		return href ? `[${text}](${href})` : text;
	}
	if (tag === 'br') {
		return '\\\n';
	}
	if (tag === 'input' && element.getAttribute('type') === 'checkbox') {
		return '';
	}
	if (tag === 'label') {
		return serializeInlineChildren(element);
	}

	return serializeInlineChildren(element);
}

function serializeFootnoteReference(element: Element): string | null {
	if (element.tagName.toLowerCase() !== 'sup') return null;
	if (!element.classList.contains('footnote-ref')) return null;
	const id = normalizeFootnoteId(element.getAttribute('data-footnote-id'));
	return id ? `[^${id}]` : null;
}

function serializeFootnoteSection(element: Element): string | null {
	if (element.tagName.toLowerCase() !== 'section') return null;
	if (!element.classList.contains('footnotes') && element.getAttribute('data-editor-clone-footnotes') !== 'true')
		return null;

	const definitions: string[] = [];
	for (const item of element.querySelectorAll(':scope > ol > li[data-footnote-id]')) {
		const id = normalizeFootnoteId(item.getAttribute('data-footnote-id'));
		if (!id) continue;
		const markdown = serializeBlockChildren(item).trim() || serializeInlineChildren(item).trim();
		const indented = markdown.replace(/\n/g, '\n    ');
		definitions.push(`[^${id}]: ${indented}`);
	}
	return definitions.length > 0 ? definitions.join('\n') : null;
}

function serializeMathBlock(element: Element): string | null {
	if (element.getAttribute(MATH_VIEW_ATTRIBUTE) !== 'block') return null;
	const source = element.getAttribute(MATH_SOURCE_DATA_ATTRIBUTE)?.trim();
	return source ? `$$\n${source}\n$$` : null;
}

function serializeMathInline(element: Element): string | null {
	if (element.getAttribute(MATH_VIEW_ATTRIBUTE) !== 'inline') return null;
	const source = element.getAttribute(MATH_SOURCE_DATA_ATTRIBUTE)?.trim();
	return source ? `$${source}$` : null;
}

function serializeMediaEmbed(element: Element): string | null {
	const tag = element.tagName.toLowerCase();
	const classes = new Set((element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
	const isMediaEmbed =
		element.getAttribute('data-editor-clone-media-embed') === 'true' ||
		classes.has('media-embed') ||
		(tag === 'figure' && classes.has('media') && !!element.querySelector('oembed[url]')) ||
		tag === 'oembed';
	if (!isMediaEmbed) return null;

	const url =
		element.getAttribute('data-url')?.trim() ||
		element.getAttribute('data-oembed-url')?.trim() ||
		element.getAttribute('url')?.trim() ||
		element.querySelector('oembed[url]')?.getAttribute('url')?.trim() ||
		element.querySelector('iframe[src]')?.getAttribute('src')?.trim() ||
		'';
	return isSafeSingleLineMediaUrl(url) ? url : null;
}

function isSafeSingleLineMediaUrl(value: string): boolean {
	return value.length > 0 && value.length <= 2048 && !/[\r\n]/.test(value);
}

function normalizeInlineText(text: string): string {
	return escapeMarkdownText(text.replace(/\u00a0/g, ' '));
}

function wrapInlineMarkdown(text: string, marker: '*' | '**' | '~~'): string {
	if (!text) return '';
	const match = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
	if (!match) return `${marker}${text}${marker}`;
	const [, leading, body, trailing] = match;
	return body ? `${leading}${marker}${body}${marker}${trailing}` : text;
}

function escapeMarkdownText(text: string): string {
	return escapeHtmlLikeTags(escapeMarkdownLinks(escapePairedMarkdownMarkers(text)));
}

function escapeMarkdownLinks(text: string): string {
	return text.replace(/\[([^\]\n]+)\]\(([^)\n]+)\)/g, (_match, label: string, href: string) => {
		return `\\[${label}\\]\\(${href}\\)`;
	});
}

function escapeHtmlLikeTags(text: string): string {
	return text.replace(/<\/?[A-Za-z][^>\n]{0,80}>/g, match => match.replace(/[<>]/g, character => `\\${character}`));
}

function escapePairedMarkdownMarkers(text: string): string {
	return text
		.replace(/`([^`\n]+)`/g, '\\`$1\\`')
		.replace(/\*([^\s*\n][^*\n]*?)\*/g, '\\*$1\\*')
		.replace(/_([^\s_\n][^_\n]*?)_/g, '\\_$1\\_');
}

function normalizeFootnoteId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > 80) return null;
	return /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(trimmed) ? trimmed : null;
}
