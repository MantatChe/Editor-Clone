// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import View from './view.js';

const ALLOWED_SVG_TAGS = new Set([
	'svg',
	'g',
	'path',
	'circle',
	'ellipse',
	'rect',
	'line',
	'polyline',
	'polygon',
	'defs',
	'clippath',
	'mask',
	'use',
	'symbol',
]);

const ALLOWED_SVG_ATTRS = new Set([
	'viewbox',
	'xmlns',
	'width',
	'height',
	'fill',
	'stroke',
	'stroke-width',
	'stroke-linecap',
	'stroke-linejoin',
	'd',
	'cx',
	'cy',
	'r',
	'rx',
	'ry',
	'x',
	'y',
	'x1',
	'y1',
	'x2',
	'y2',
	'points',
	'transform',
	'opacity',
	'fill-rule',
	'clip-rule',
	'clip-path',
	'mask',
	'id',
	'class',
	'aria-hidden',
	'role',
	'focusable',
]);

const URL_CAPABLE_SVG_ATTRS = new Set(['fill', 'stroke', 'clip-path', 'mask']);
const SANITIZE_CACHE_LIMIT = 256;

/**
 * Inline SVG icon view. Decorative icons are exposed with `aria-hidden="true"`.
 *
 * @see https://www.w3.org/WAI/WCAG21/Understanding/non-text-content.html
 */
export default class IconView extends View {
	constructor() {
		super();
		this.set({ content: '', isMonochrome: true });
		this.on('change:content', () => this._updateSvg());
		this.on('change:isMonochrome', () => this._syncClassNames());
	}

	override render(): void {
		super.render();
		this._syncClassNames();
		this._updateSvg();
	}

	protected override createElement(): HTMLElement {
		const span = document.createElement('span');
		span.className = 'ck ck-icon ck-reset_all-excluded ck-icon--monochrome';
		span.setAttribute('aria-hidden', 'true');
		Object.assign(span.style, {
			display: 'inline-flex',
			width: '1em',
			height: '1em',
			lineHeight: '1',
			alignItems: 'center',
			justifyContent: 'center',
			flex: '0 0 auto',
		});
		return span;
	}

	private _updateSvg(): void {
		if (!this.element) return;
		this.element.innerHTML = '';
		const content = String(this.get('content') ?? '');
		if (!content) return;

		const sanitized = sanitizeSvg(content);
		const template = document.createElement('template');
		template.innerHTML = sanitized;
		const svg = template.content.querySelector('svg');
		if (svg) {
			svg.setAttribute('aria-hidden', 'true');
			svg.setAttribute('focusable', 'false');
			svg.setAttribute('width', '1em');
			svg.setAttribute('height', '1em');
			Object.assign((svg as SVGSVGElement).style, {
				display: 'block',
				width: '1em',
				height: '1em',
				overflow: 'visible',
			});
			this.element.appendChild(svg);
		}
	}

	private _syncClassNames(): void {
		if (!this.element) return;
		const classes = ['ck', 'ck-icon', 'ck-reset_all-excluded'];
		if (this.get('isMonochrome') !== false) classes.push('ck-icon--monochrome');
		this.element.className = classes.join(' ');
	}
}

/** @see https://html.spec.whatwg.org/multipage/scripting.html — script-disabled SVG subset */
/** @see https://github.com/cure53/DOMPurify — allowlist sanitization pattern */
const SANITIZE_CACHE = new Map<string, string>();

function sanitizeSvg(source: string): string {
	const cached = SANITIZE_CACHE.get(source);
	if (cached !== undefined) return cached;

	const parser = new DOMParser();
	const doc = parser.parseFromString(source, 'image/svg+xml');
	const parseError = doc.querySelector('parsererror');
	if (parseError) {
		throw new EditorCloneError('ui:icon-invalid-svg');
	}

	const root = doc.documentElement;
	if (root.tagName.toLowerCase() !== 'svg') {
		throw new EditorCloneError('ui:icon-root-must-be-svg');
	}

	const result = serializeSanitizedNode(root);
	if (SANITIZE_CACHE.size >= SANITIZE_CACHE_LIMIT) {
		const oldest = SANITIZE_CACHE.keys().next().value as string | undefined;
		if (oldest !== undefined) SANITIZE_CACHE.delete(oldest);
	}
	SANITIZE_CACHE.set(source, result);
	return result;
}

function serializeSanitizedNode(node: Element): string {
	const tag = node.tagName.toLowerCase();
	if (!ALLOWED_SVG_TAGS.has(tag)) {
		throw new EditorCloneError('ui:icon-disallowed-svg-tag', { tag });
	}

	const attrs: string[] = [];
	for (const attr of node.attributes) {
		const name = attr.name.toLowerCase();
		if (name.startsWith('on')) continue;
		if (name === 'href' || name === 'xlink:href') {
			if (!attr.value.startsWith('#')) {
				throw new EditorCloneError('ui:icon-external-href-forbidden');
			}
		}
		if (URL_CAPABLE_SVG_ATTRS.has(name)) {
			assertLocalSvgUrlReferences(attr.value);
		}
		if (!ALLOWED_SVG_ATTRS.has(name) && !name.startsWith('data-')) continue;
		attrs.push(`${serializeSvgAttributeName(name)}="${escapeAttr(attr.value)}"`);
	}

	const children = [...node.children].map(child => serializeSanitizedNode(child)).join('');

	return `<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}>${children}</${tag}>`;
}

function assertLocalSvgUrlReferences(value: string): void {
	const urlPattern = /url\(\s*(['"]?)(.*?)\1\s*\)/giu;
	let match: RegExpExecArray | null;
	while ((match = urlPattern.exec(value)) !== null) {
		const target = match[2]!.trim();
		if (!target.startsWith('#')) {
			throw new EditorCloneError('ui:icon-external-url-forbidden');
		}
	}
}

function escapeAttr(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function serializeSvgAttributeName(name: string): string {
	return name === 'viewbox' ? 'viewBox' : name;
}
