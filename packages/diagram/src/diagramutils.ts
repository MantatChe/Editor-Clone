// SPDX-License-Identifier: MIT

export type DiagramRenderStatus = 'ok' | 'error';

export interface DiagramRenderInput {
	readonly language: string;
	readonly source: string;
}

export interface DiagramRenderResult {
	readonly status: DiagramRenderStatus;
	readonly html: string;
	readonly text: string;
	readonly error?: string;
}

export type DiagramRendererOutput = string | DiagramRenderResult | Node | null | undefined;
export type DiagramRenderer = (input: DiagramRenderInput) => DiagramRendererOutput;

export interface DiagramPreviewResult extends DiagramRenderResult {
	readonly domNode?: Node;
}

const MAX_DIAGRAM_SOURCE_LENGTH = 50000;
const MAX_DIAGRAM_LANGUAGE_LENGTH = 48;
const DEFAULT_LANGUAGE = 'mermaid';
const FORBIDDEN_PREVIEW_TAGS = new Set([
	'script',
	'style',
	'iframe',
	'frame',
	'object',
	'embed',
	'form',
	'base',
	'link',
	'meta',
]);
const SCRIPTABLE_URL_ATTRIBUTES = new Set(['href', 'src', 'srcdoc', 'data', 'xlink:href']);

/** Normalizes diagram source while preserving newlines and indentation. */
export function normalizeDiagramSource(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value
		.replace(/\r\n?/g, '\n')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, '')
		.trim();
	if (!normalized) return null;
	return normalized.slice(0, MAX_DIAGRAM_SOURCE_LENGTH);
}

/** Normalizes a diagram language id to a safe token. */
export function normalizeDiagramLanguage(value: unknown, fallback = DEFAULT_LANGUAGE): string {
	const fallbackToken = sanitizeLanguageToken(fallback) ?? DEFAULT_LANGUAGE;
	if (typeof value !== 'string') return fallbackToken;
	return sanitizeLanguageToken(value) ?? fallbackToken;
}

/** Renders a diagram preview using the optional integrator renderer, with safe fallback/error states. */
export function renderDiagramPreview(
	input: DiagramRenderInput,
	renderer: DiagramRenderer | null | undefined,
): DiagramPreviewResult {
	const language = normalizeDiagramLanguage(input.language);
	const source = normalizeDiagramSource(input.source) ?? '';
	if (!source) return errorPreview(language, '', 'Diagram source cannot be empty.');

	if (!renderer) return fallbackPreview(language, source);

	try {
		const output = renderer({ language, source });
		if (isDomNode(output)) {
			return {
				status: 'ok',
				html: '',
				text: source,
				domNode: sanitizeDiagramPreviewNode(output.cloneNode(true)),
			};
		}
		if (typeof output === 'string') {
			return { status: 'ok', html: sanitizeDiagramPreviewHtml(output), text: source };
		}
		if (isDiagramRenderResult(output)) {
			return {
				status: output.status,
				html: sanitizeDiagramPreviewHtml(output.html),
				text: typeof output.text === 'string' ? output.text : source,
				...(output.error ? { error: output.error } : {}),
			};
		}
		return errorPreview(language, source, 'Diagram renderer returned no preview.');
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Diagram renderer failed.';
		return errorPreview(
			language,
			source,
			message.startsWith('Diagram renderer') ? message : `Diagram renderer failed: ${message}`,
		);
	}
}

/** Sanitizes renderer-provided preview HTML for editing-view display. */
export function sanitizeDiagramPreviewHtml(html: string): string {
	if (!html) return '';
	if (/^\s*<svg(?:\s|>)/i.test(html) && typeof DOMParser === 'function' && typeof XMLSerializer === 'function') {
		const svgDocument = new DOMParser().parseFromString(html, 'image/svg+xml');
		if (svgDocument.documentElement && svgDocument.documentElement.tagName.toLowerCase() === 'svg') {
			sanitizeDiagramPreviewNode(svgDocument.documentElement);
			return new XMLSerializer().serializeToString(svgDocument.documentElement);
		}
	}
	if (typeof globalThis.document !== 'undefined' && typeof globalThis.document.createElement === 'function') {
		const template = globalThis.document.createElement('template');
		template.innerHTML = html;
		sanitizeDiagramPreviewNode(template.content);
		return template.innerHTML;
	}
	if (typeof DOMParser !== 'function') return stripDangerousPreviewMarkup(html);
	const parsedDocument = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	sanitizeDiagramPreviewNode(parsedDocument.body);
	return parsedDocument.body.innerHTML;
}

export function escapeHtml(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function sanitizeLanguageToken(value: string): string | null {
	const normalized = value.trim().toLowerCase().replace(/\s+/g, '-').slice(0, MAX_DIAGRAM_LANGUAGE_LENGTH);
	if (!/^[a-z0-9][a-z0-9_.+-]*$/.test(normalized)) return null;
	return normalized;
}

function fallbackPreview(language: string, source: string): DiagramPreviewResult {
	return {
		status: 'ok',
		html: [
			'<div class="editor-diagram__fallback">',
			'<strong>Diagram preview renderer not configured.</strong>',
			`<pre><code data-diagram-language="${escapeHtml(language)}">${escapeHtml(source)}</code></pre>`,
			'</div>',
		].join(''),
		text: source,
	};
}

function errorPreview(language: string, source: string, error: string): DiagramPreviewResult {
	return {
		status: 'error',
		html: [
			`<div class="editor-diagram__error" data-diagram-language="${escapeHtml(language)}">`,
			`<strong>${escapeHtml(error)}</strong>`,
			source ? `<pre><code>${escapeHtml(source)}</code></pre>` : '',
			'</div>',
		].join(''),
		text: source,
		error,
	};
}

function isDiagramRenderResult(value: unknown): value is DiagramRenderResult {
	return (
		!!value &&
		typeof value === 'object' &&
		((value as { status?: unknown }).status === 'ok' || (value as { status?: unknown }).status === 'error') &&
		typeof (value as { html?: unknown }).html === 'string'
	);
}

function isDomNode(value: unknown): value is Node {
	return !!value && typeof Node !== 'undefined' && value instanceof Node;
}

function sanitizeDiagramPreviewNode(node: Node): Node {
	if (node.nodeType === Node.ELEMENT_NODE) sanitizeElement(node as Element);
	for (const child of Array.from(node.childNodes)) {
		if (child.nodeType === Node.ELEMENT_NODE) {
			const tag = (child as Element).tagName.toLowerCase();
			if (FORBIDDEN_PREVIEW_TAGS.has(tag)) {
				child.parentNode?.removeChild(child);
				continue;
			}
		}
		sanitizeDiagramPreviewNode(child);
	}
	return node;
}

function sanitizeElement(element: Element): void {
	for (const attr of Array.from(element.attributes)) {
		const name = attr.name.toLowerCase();
		const value = attr.value.trim().toLowerCase();
		if (name.startsWith('on')) {
			element.removeAttribute(attr.name);
			continue;
		}
		if (
			SCRIPTABLE_URL_ATTRIBUTES.has(name) &&
			(value.startsWith('javascript:') || value.startsWith('data:text/html'))
		) {
			element.removeAttribute(attr.name);
		}
	}
}

function stripDangerousPreviewMarkup(html: string): string {
	return html
		.replace(/<\/?(?:script|style|iframe|frame|object|embed|form|base|link|meta)\b[^>]*>/gi, '')
		.replace(/\son[a-z]+\s*=\s*(?:("[^"]*")|('[^']*')|[^\s>]+)/gi, '')
		.replace(
			/\s(?:href|src|srcdoc|data|xlink:href)\s*=\s*(["'])?\s*(?:javascript:|data:text\/html)[^\s>]*\1?/gi,
			'',
		);
}
