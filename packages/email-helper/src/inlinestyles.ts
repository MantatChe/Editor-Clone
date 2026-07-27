// SPDX-License-Identifier: MIT

export interface EmailInlineStyleOptions {
	/** Remove editor-owned `editor-*` classes after equivalent inline styles are applied. */
	readonly stripEditorClasses?: boolean;
	/** Apply email table styles to every table, not only tables marked as layout/plain output. */
	readonly inlineAllTables?: boolean;
	/** Apply baseline cell styles to td/th tags inside matched email tables. Defaults to true. */
	readonly styleCells?: boolean;
}

const TABLE_EMAIL_STYLES = Object.freeze({
	'border-collapse': 'collapse',
	'border-spacing': '0',
});

const CELL_EMAIL_STYLES = Object.freeze({
	padding: '0',
	'vertical-align': 'top',
});

interface AttributeToken {
	name: string;
	value: string | null;
}

/** Adds conservative inline styles used by email clients while preserving this editor's HTML shape. */
export function inlineEmailStyles(html: string, options: EmailInlineStyleOptions = {}): string {
	if (!html) return html;
	return html.replace(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi, (match, rawAttributes: string, body: string) => {
		const attrs = parseAttributes(rawAttributes);
		if (!shouldInlineTable(attrs, options)) return match;

		removeStyleProperties(attrs, ['margin-left', 'margin-right']);
		mergeStyle(attrs, TABLE_EMAIL_STYLES);
		if (options.stripEditorClasses === true) stripEditorClasses(attrs);
		const nextBody =
			options.styleCells === false
				? body
				: body.replace(/<(td|th)\b([^>]*)>/gi, (_cellMatch, tagName: string, rawCellAttributes: string) => {
						const cellAttrs = parseAttributes(rawCellAttributes);
						mergeStyle(cellAttrs, CELL_EMAIL_STYLES);
						if (options.stripEditorClasses === true) stripEditorClasses(cellAttrs);
						return `<${tagName}${formatAttributes(cellAttrs)}>`;
					});
		return `<table${formatAttributes(attrs)}>${nextBody}</table>`;
	});
}

function shouldInlineTable(attrs: readonly AttributeToken[], options: EmailInlineStyleOptions): boolean {
	if (options.inlineAllTables === true) return true;
	const className = getAttribute(attrs, 'class') ?? '';
	const role = getAttribute(attrs, 'role') ?? '';
	return /(?:^|\s)editor-(?:layout-table|table-plain-output)(?:\s|$)/.test(className) || role === 'presentation';
}

function parseAttributes(source: string): AttributeToken[] {
	const attrs: AttributeToken[] = [];
	const pattern = /([^\s=\"'<>`]+)(?:\s*=\s*(\"([^\"]*)\"|'([^']*)'|([^\s\"'=<>`]+)))?/g;
	let match: RegExpExecArray | null;
	while ((match = pattern.exec(source))) {
		attrs.push({ name: match[1]!, value: match[3] ?? match[4] ?? match[5] ?? null });
	}
	return attrs;
}

function formatAttributes(attrs: readonly AttributeToken[]): string {
	if (attrs.length === 0) return '';
	return attrs
		.map(attr => (attr.value === null ? attr.name : `${attr.name}="${escapeAttribute(attr.value)}"`))
		.map(attr => ` ${attr}`)
		.join('');
}

function escapeAttribute(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function getAttribute(attrs: readonly AttributeToken[], name: string): string | null {
	const attr = attrs.find(item => item.name.toLowerCase() === name.toLowerCase());
	return attr?.value ?? null;
}

function setAttribute(attrs: AttributeToken[], name: string, value: string | null): void {
	const attr = attrs.find(item => item.name.toLowerCase() === name.toLowerCase());
	if (attr) {
		attr.value = value;
		return;
	}
	attrs.push({ name, value });
}

function removeAttribute(attrs: AttributeToken[], name: string): void {
	const index = attrs.findIndex(item => item.name.toLowerCase() === name.toLowerCase());
	if (index >= 0) attrs.splice(index, 1);
}

function mergeStyle(attrs: AttributeToken[], defaults: Readonly<Record<string, string>>): void {
	const entries = parseStyle(getAttribute(attrs, 'style') ?? '');
	for (const [property, value] of Object.entries(defaults)) {
		if (!entries.some(entry => entry.property.toLowerCase() === property)) {
			entries.push({ property, value });
		}
	}
	setAttribute(attrs, 'style', entries.map(entry => `${entry.property}:${entry.value}`).join(';'));
}

function removeStyleProperties(attrs: AttributeToken[], properties: readonly string[]): void {
	const style = getAttribute(attrs, 'style');
	if (!style) return;
	const blocked = new Set(properties.map(property => property.toLowerCase()));
	const entries = parseStyle(style).filter(entry => !blocked.has(entry.property.toLowerCase()));
	if (entries.length > 0) {
		setAttribute(attrs, 'style', entries.map(entry => `${entry.property}:${entry.value}`).join(';'));
	} else {
		removeAttribute(attrs, 'style');
	}
}

function parseStyle(style: string): Array<{ property: string; value: string }> {
	const entries: Array<{ property: string; value: string }> = [];
	for (const part of style.split(';')) {
		const [property, ...valueParts] = part.split(':');
		const key = property?.trim();
		const value = valueParts.join(':').trim();
		if (key && value) entries.push({ property: key, value });
	}
	return entries;
}

function stripEditorClasses(attrs: AttributeToken[]): void {
	const className = getAttribute(attrs, 'class');
	if (!className) return;
	const next = className
		.split(/\s+/)
		.map(token => token.trim())
		.filter(token => token && !token.startsWith('editor-'))
		.join(' ');
	if (next) setAttribute(attrs, 'class', next);
	else removeAttribute(attrs, 'class');
}
