// SPDX-License-Identifier: MIT

import { marked } from 'marked';

marked.setOptions({
	gfm: true,
	breaks: false,
});

/** Maps marked GFM task list HTML to todo-list markup for P3 upcast. */
export function normalizeMarkdownTaskListsHtml(html: string): string {
	if (!html || typeof globalThis.DOMParser !== 'function') return html;

	const document = new globalThis.DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
	const root = document.body.firstElementChild;
	if (!root) return html;

	for (const list of root.querySelectorAll('ul')) {
		if (!isGfmTaskList(list)) continue;
		list.classList.add('todo-list');
		for (const item of list.querySelectorAll(':scope > li')) {
			normalizeTaskListItem(item);
		}
	}

	return root.innerHTML.trim();
}

function isGfmTaskList(list: Element): boolean {
	const items = list.querySelectorAll(':scope > li');
	if (items.length === 0) return false;
	return [...items].every(item => item.querySelector(':scope > input[type="checkbox"]'));
}

function normalizeTaskListItem(item: Element): void {
	const input = item.querySelector(':scope > input[type="checkbox"]');
	if (!input) return;

	const label = item.ownerDocument.createElement('label');
	const normalizedInput = item.ownerDocument.createElement('input');
	normalizedInput.setAttribute('type', 'checkbox');
	normalizedInput.setAttribute('disabled', 'disabled');
	if (input.hasAttribute('checked')) normalizedInput.setAttribute('checked', 'checked');

	label.append(normalizedInput);
	while (input.nextSibling) {
		label.append(input.nextSibling);
	}

	input.remove();
	item.prepend(label);
}

const ADMONITION_OPEN_RE = /^:::\s*([a-z][a-z0-9_-]{0,39})(?:\s+(.+?))?\s*$/i;
const ADMONITION_CLOSE_RE = /^:::\s*$/;
const FOOTNOTE_DEFINITION_RE = /^\[\^([^\]\r\n]+)\]:\s*(.*)$/;
const FOOTNOTE_REFERENCE_RE = /\[\^([^\]\r\n]+)\]/g;
const DETAILS_OPEN_RE = /^\s*<details\b([^>]*)>\s*(?:<summary>([\s\S]*?)<\/summary>)?\s*$/i;
const DETAILS_SUMMARY_RE = /^\s*<summary>([\s\S]*?)<\/summary>\s*$/i;
const DETAILS_CLOSE_RE = /^\s*<\/details>\s*$/i;

/** Expands fenced admonition blocks into semantic HTML before marked runs. */
export function renderMarkdownAdmonitionFences(markdown: string): string {
	const lines = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
	const rendered: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? '';
		const match = line.match(ADMONITION_OPEN_RE);
		if (!match) {
			rendered.push(line);
			continue;
		}

		const body: string[] = [];
		let closeIndex = -1;
		for (let j = i + 1; j < lines.length; j++) {
			const candidate = lines[j] ?? '';
			if (ADMONITION_CLOSE_RE.test(candidate)) {
				closeIndex = j;
				break;
			}
			body.push(candidate);
		}

		if (closeIndex === -1) {
			rendered.push(line);
			continue;
		}

		const type = normalizeAdmonitionType(match[1] ?? 'note');
		const title = (match[2] ?? titleFromType(type)).trim();
		const bodyMarkdown = renderMarkdownAdmonitionFences(body.join('\n'));
		const bodyHtml = (marked.parse(bodyMarkdown, { async: false }) as string).trim();
		rendered.push(
			`<aside class="admonition admonition-${type}" data-admonition-type="${type}"><p class="admonition-title">${escapeHtml(title)}</p>${bodyHtml}</aside>`,
		);
		i = closeIndex;
	}
	return rendered.join('\n');
}

const BLOCK_MATH_FENCE_RE = /^\s*\$\$\s*$/;

/** Expands $...$ / $$...$$ formula syntax into semantic HTML before marked runs. */
export function renderMarkdownMath(markdown: string): string {
	const lines = markdown.split('\n');
	const rendered: string[] = [];
	let fencedCode = false;
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index] ?? '';
		if (/^\s*```/.test(line)) {
			fencedCode = !fencedCode;
			rendered.push(line);
			continue;
		}
		if (!fencedCode && BLOCK_MATH_FENCE_RE.test(line)) {
			const body: string[] = [];
			let closeIndex = -1;
			for (let j = index + 1; j < lines.length; j++) {
				if (BLOCK_MATH_FENCE_RE.test(lines[j] ?? '')) {
					closeIndex = j;
					break;
				}
				body.push(lines[j] ?? '');
			}
			if (closeIndex !== -1) {
				const source = body.join('\n').trim();
				if (source) {
					rendered.push(
						`<div data-editor-clone-math="block" data-editor-clone-math-source="${escapeHtml(source)}">${escapeHtml(source)}</div>`,
					);
					index = closeIndex;
					continue;
				}
			}
		}
		rendered.push(fencedCode ? line : renderInlineMath(line));
	}
	return rendered.join('\n');
}

function renderInlineMath(line: string): string {
	let output = '';
	let cursor = 0;
	while (cursor < line.length) {
		const start = findInlineDollar(line, cursor);
		if (start === -1) {
			output += line.slice(cursor);
			break;
		}
		const end = findInlineDollar(line, start + 1);
		if (end === -1) {
			output += line.slice(cursor);
			break;
		}
		const source = line.slice(start + 1, end).trim();
		if (!source) {
			output += line.slice(cursor, end + 1);
			cursor = end + 1;
			continue;
		}
		output += line.slice(cursor, start);
		output += `<span data-editor-clone-math="inline" data-editor-clone-math-source="${escapeHtml(source)}">${escapeHtml(source)}</span>`;
		cursor = end + 1;
	}
	return output;
}

function findInlineDollar(line: string, start: number): number {
	for (let index = start; index < line.length; index++) {
		if (line[index] !== '$') continue;
		if (line[index - 1] === '\\' || line[index + 1] === '$') continue;
		return index;
	}
	return -1;
}

/** Parses Markdown data strings into HTML for the HTML upcast pipeline. */
export function parseMarkdownToHtml(markdown: string): string {
	const normalized = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
	const html = marked.parse(
		renderMarkdownDetailsBlocks(
			renderMarkdownFootnotes(
				renderMarkdownMath(renderMarkdownAdmonitionFences(normalizeLooseMarkdownTodoMarkers(normalized))),
			),
		),
		{
			async: false,
		},
	) as string;
	const normalizedHtml = normalizeInterBlockWhitespace(
		normalizeMarkdownMathHtml(normalizeMarkdownTaskListsHtml(html.trim())),
	);

	// `marked` intentionally treats every run of blank lines as one block
	// separator. In an editor data round-trip that loses user-entered empty
	// paragraphs, so retain the extra separators as explicit empty blocks.
	return preserveExtraMarkdownBlankLines(normalized, normalizedHtml);
}

function preserveExtraMarkdownBlankLines(markdown: string, html: string): string {
	const extraBlankLineRuns = [...markdown.matchAll(/\n{3,}/g)];
	if (extraBlankLineRuns.length === 0) return html;

	let output = html;
	for (const run of extraBlankLineRuns) {
		const emptyBlocks = '<p></p>'.repeat(Math.max(1, run[0].length - 3));
		output = output.replace(/<\/p>\s*<p>/, `</p>${emptyBlocks}<p>`);
	}
	return output;
}

/**
 * Normalizes the loose todo markers that authors commonly type in WYSIWYG/Markdown mode.
 *
 * Marked only treats `- [ ] item` / `- [x] item` as GFM task-list items. A pasted or `setData()` Markdown
 * document can contain the same editor-visible todo syntax without the leading list bullet (`[] item`,
 * `[ ] item`, `[x] item`) or with an empty checkbox marker inside an existing bullet (`- [] item`). Normalize
 * those forms before marked runs so programmatic input follows the same todo-list path as interactive typing.
 */
function normalizeLooseMarkdownTodoMarkers(markdown: string): string {
	const lines = markdown.split('\n');
	let fencedCode = false;

	return lines
		.map(line => {
			if (/^\s*(?:```|~~~)/.test(line)) {
				fencedCode = !fencedCode;
				return line;
			}
			if (fencedCode) return line;

			const bulleted = line.match(/^(\s*(?:[-+*])\s+)\[\](?=\s|$)(.*)$/);
			if (bulleted) return `${bulleted[1]}[ ]${bulleted[2]}`;

			if (/^(?: {4,}|\t)/.test(line)) return line;
			const rootTodo = line.match(/^(\s*)(\[(?:\s|x|X)?\])(?=\s|$)(.*)$/);
			if (!rootTodo) return line;

			const marker = rootTodo[2]!.toLowerCase() === '[x]' ? '[x]' : '[ ]';
			return `${rootTodo[1]}- ${marker}${rootTodo[3]}`;
		})
		.join('\n');
}

/** Expands raw GFM details blocks so Markdown inside the details body becomes editable HTML. */
export function renderMarkdownDetailsBlocks(markdown: string): string {
	const lines = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
	const rendered: string[] = [];

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index] ?? '';
		const open = line.match(DETAILS_OPEN_RE);
		if (!open) {
			rendered.push(line);
			continue;
		}

		let summary = open[2] ?? null;
		let bodyStart = index + 1;
		if (summary === null) {
			const summaryMatch = (lines[bodyStart] ?? '').match(DETAILS_SUMMARY_RE);
			if (!summaryMatch) {
				rendered.push(line);
				continue;
			}
			summary = summaryMatch[1] ?? '';
			bodyStart++;
		}

		const body: string[] = [];
		let closeIndex = -1;
		for (let cursor = bodyStart; cursor < lines.length; cursor++) {
			const candidate = lines[cursor] ?? '';
			if (DETAILS_CLOSE_RE.test(candidate)) {
				closeIndex = cursor;
				break;
			}
			body.push(candidate);
		}

		if (closeIndex === -1) {
			rendered.push(line);
			continue;
		}

		const bodyPrepared = renderMarkdownDetailsBlocks(
			renderMarkdownFootnotes(renderMarkdownMath(renderMarkdownAdmonitionFences(body.join('\n')))),
		);
		const bodyHtml = (marked.parse(bodyPrepared, { async: false }) as string).trim();
		const summaryHtml = marked.parseInline(summary, { async: false }) as string;
		rendered.push(
			`<details${normalizeDetailsAttributes(open[1])}><summary>${summaryHtml}</summary>${bodyHtml}</details>`,
		);
		index = closeIndex;
	}

	return rendered.join('\n');
}

/** Expands GFM footnote references and definitions into semantic footnote HTML. */
export function renderMarkdownFootnotes(markdown: string): string {
	const extracted = extractMarkdownFootnotes(markdown);
	if (extracted.definitions.length === 0) return markdown;

	const referencedIds: string[] = [];
	const seenReferences = new Set<string>();
	const body = extracted.body.replace(FOOTNOTE_REFERENCE_RE, (match, rawId: string) => {
		const id = normalizeFootnoteId(rawId);
		if (!id || !extracted.definitionById.has(id)) return match;
		if (!seenReferences.has(id)) {
			seenReferences.add(id);
			referencedIds.push(id);
		}
		const number = referencedIds.indexOf(id) + 1;
		return `<sup class="footnote-ref" data-footnote-id="${escapeHtml(id)}">${number}</sup>`;
	});

	const orderedDefinitions = [
		...referencedIds,
		...extracted.definitions.map(definition => definition.id).filter(id => !seenReferences.has(id)),
	];
	if (orderedDefinitions.length === 0) return body;

	const items = orderedDefinitions
		.map(id => {
			const definition = extracted.definitionById.get(id);
			if (!definition) return '';
			const definitionHtml = marked.parse(definition.markdown.trim() || ' ', { async: false }) as string;
			return `<li data-footnote-id="${escapeHtml(id)}">${definitionHtml.trim()}</li>`;
		})
		.filter(Boolean)
		.join('');
	if (!items) return body;
	return `${body.trimEnd()}\n\n<section class="footnotes" data-editor-clone-footnotes="true"><ol>${items}</ol></section>`;
}

interface ExtractedFootnotes {
	readonly body: string;
	readonly definitions: readonly FootnoteDefinition[];
	readonly definitionById: ReadonlyMap<string, FootnoteDefinition>;
}

interface FootnoteDefinition {
	readonly id: string;
	readonly markdown: string;
}

function extractMarkdownFootnotes(markdown: string): ExtractedFootnotes {
	const lines = markdown.split('\n');
	const bodyLines: string[] = [];
	const definitions: FootnoteDefinition[] = [];
	const definitionById = new Map<string, FootnoteDefinition>();
	let fencedCode = false;

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index] ?? '';
		if (/^\s*```/.test(line)) {
			fencedCode = !fencedCode;
			bodyLines.push(line);
			continue;
		}

		const match = fencedCode ? null : line.match(FOOTNOTE_DEFINITION_RE);
		const id = normalizeFootnoteId(match?.[1]);
		if (!match || !id) {
			bodyLines.push(line);
			continue;
		}

		const definitionLines = [match[2] ?? ''];
		let cursor = index + 1;
		for (; cursor < lines.length; cursor++) {
			const next = lines[cursor] ?? '';
			if (FOOTNOTE_DEFINITION_RE.test(next)) break;
			if (next.trim() === '') {
				definitionLines.push('');
				continue;
			}
			if (/^(?: {4}|\t)/.test(next)) {
				definitionLines.push(next.replace(/^(?: {1,4}|\t)/, ''));
				continue;
			}
			break;
		}
		index = cursor - 1;

		if (definitionById.has(id)) continue;
		const definition = { id, markdown: definitionLines.join('\n').trimEnd() };
		definitions.push(definition);
		definitionById.set(id, definition);
	}

	return { body: bodyLines.join('\n'), definitions, definitionById };
}

function normalizeMarkdownMathHtml(html: string): string {
	return html
		.replace(/\n(?=<div data-editor-clone-math="block")/g, '')
		.replace(/(<div data-editor-clone-math="block"[\s\S]*?<\/div>)\n(?=<)/g, '$1');
}

function normalizeInterBlockWhitespace(html: string): string {
	return html.replace(/>\n+(?=<)/g, '>');
}

function normalizeAdmonitionType(value: string): string {
	const normalized = value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return /^[a-z][a-z0-9_-]{0,39}$/.test(normalized) ? normalized : 'note';
}

function titleFromType(type: string): string {
	return type
		.split(/[-_]+/g)
		.filter(Boolean)
		.map(part => part.charAt(0).toUpperCase() + part.slice(1))
		.join(' ');
}

function normalizeDetailsAttributes(rawAttributes: string | undefined): string {
	return /\bopen\b/i.test(rawAttributes ?? '') ? ' open' : '';
}

function escapeHtml(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function normalizeFootnoteId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > 80) return null;
	const normalized = trimmed.replace(/\s+/g, '-');
	return /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(normalized) ? normalized : null;
}
