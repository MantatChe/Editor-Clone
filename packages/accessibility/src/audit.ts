// SPDX-License-Identifier: MIT

export type AccessibilityIssueSeverity = 'error' | 'warning';

export interface AccessibilityIssue {
	readonly code: string;
	readonly severity: AccessibilityIssueSeverity;
	readonly message: string;
	readonly selector: string;
}

export interface AccessibilityAuditResult {
	readonly ok: boolean;
	readonly issues: readonly AccessibilityIssue[];
}

export interface AccessibilityAuditOptions {
	readonly includeHidden?: boolean;
	readonly rootLabel?: string;
}

const CONTROL_SELECTOR = [
	'button',
	'input',
	'select',
	'textarea',
	'a[href]',
	'[role="button"]',
	'[role="combobox"]',
	'[role="menuitem"]',
	'[role="option"]',
	'[tabindex]',
].join(',');

const TOOLBAR_FOCUSABLE_SELECTOR = [
	'button',
	'input',
	'select',
	'textarea',
	'a[href]',
	'[role="button"]',
	'[tabindex]',
].join(',');

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]';
const TOOLBAR_SELECTOR = '[role="toolbar"]';

export function auditEditorAccessibility(
	root: ParentNode = globalThis.document,
	options: AccessibilityAuditOptions = {},
): AccessibilityAuditResult {
	const includeHidden = options.includeHidden === true;
	const issues: AccessibilityIssue[] = [];
	const labelPrefix = options.rootLabel ? `${options.rootLabel}: ` : '';

	for (const control of queryElements(root, CONTROL_SELECTOR)) {
		if (!includeHidden && isHiddenFromAudit(control)) continue;
		if (!requiresAccessibleName(control)) continue;
		if (hasAccessibleName(control)) continue;
		issues.push({
			code: 'control-name-missing',
			severity: 'error',
			selector: selectorFor(control),
			message: `${labelPrefix}interactive control must expose an accessible name`,
		});
	}

	for (const dialog of queryElements(root, DIALOG_SELECTOR)) {
		if (!includeHidden && isHiddenFromAudit(dialog)) continue;
		if (hasAccessibleName(dialog)) continue;
		issues.push({
			code: 'dialog-name-missing',
			severity: 'error',
			selector: selectorFor(dialog),
			message: `${labelPrefix}dialog must expose an accessible name`,
		});
	}

	for (const toolbar of queryElements(root, TOOLBAR_SELECTOR)) {
		if (!includeHidden && isHiddenFromAudit(toolbar)) continue;
		if (!hasAccessibleName(toolbar)) {
			issues.push({
				code: 'toolbar-name-missing',
				severity: 'error',
				selector: selectorFor(toolbar),
				message: `${labelPrefix}toolbar must expose an accessible name`,
			});
		}
		if (!toolbar.hasAttribute('aria-orientation')) {
			issues.push({
				code: 'toolbar-orientation-missing',
				severity: 'warning',
				selector: selectorFor(toolbar),
				message: `${labelPrefix}toolbar should declare aria-orientation for deterministic keyboard audits`,
			});
		}
		issues.push(...auditToolbarRovingTabindex(toolbar, options));
	}

	return { ok: !issues.some(issue => issue.severity === 'error'), issues };
}

export function assertAccessibilityAuditPass(
	root: ParentNode = globalThis.document,
	options: AccessibilityAuditOptions = {},
): void {
	const result = auditEditorAccessibility(root, options);
	if (result.ok && result.issues.length === 0) return;
	const summary = result.issues
		.map(issue => `${issue.severity.toUpperCase()} ${issue.code} ${issue.selector}: ${issue.message}`)
		.join('\n');
	throw new Error(`Accessibility audit failed:\n${summary}`);
}

export function auditToolbarRovingTabindex(
	toolbar: HTMLElement,
	options: AccessibilityAuditOptions = {},
): AccessibilityIssue[] {
	const includeHidden = options.includeHidden === true;
	const controls = queryElements(toolbar, TOOLBAR_FOCUSABLE_SELECTOR).filter(control => {
		if (!includeHidden && isHiddenFromAudit(control)) return false;
		return isFocusableControl(control);
	});
	if (controls.length <= 1) return [];

	const issues: AccessibilityIssue[] = [];
	const active = controls.filter(control => control.getAttribute('tabindex') === '0');
	const missingRoving = controls.filter(control => !['0', '-1'].includes(control.getAttribute('tabindex') ?? ''));

	if (active.length !== 1) {
		issues.push({
			code: 'toolbar-roving-active-count',
			severity: 'error',
			selector: selectorFor(toolbar),
			message: `toolbar must have exactly one roving tabindex=0 control; found ${active.length}`,
		});
	}

	for (const control of missingRoving) {
		issues.push({
			code: 'toolbar-roving-tabindex-missing',
			severity: 'error',
			selector: selectorFor(control),
			message: 'toolbar control must participate in roving tabindex with tabindex="0" or tabindex="-1"',
		});
	}

	return issues;
}

export function getAccessibleName(element: Element): string {
	const ariaLabel = element.getAttribute('aria-label')?.trim();
	if (ariaLabel) return ariaLabel;

	const labelledBy = element.getAttribute('aria-labelledby')?.trim();
	if (labelledBy) {
		const doc = element.ownerDocument;
		const text = labelledBy
			.split(/\s+/)
			.map(id => doc.getElementById(id)?.textContent?.trim() ?? '')
			.filter(Boolean)
			.join(' ')
			.trim();
		if (text) return text;
	}

	if (
		element instanceof HTMLInputElement ||
		element instanceof HTMLSelectElement ||
		element instanceof HTMLTextAreaElement
	) {
		const id = element.id;
		if (id) {
			const label = element.ownerDocument.querySelector<HTMLLabelElement>(`label[for="${cssEscape(id)}"]`);
			const text = label?.textContent?.trim();
			if (text) return text;
		}
	}

	const title = element.getAttribute('title')?.trim();
	if (title) return title;

	return visibleText(element).trim();
}

export function hasAccessibleName(element: Element): boolean {
	return getAccessibleName(element).length > 0;
}

export function isHiddenFromAudit(element: Element): boolean {
	if (element.closest('[hidden], [aria-hidden="true"]')) return true;
	if (!(element instanceof HTMLElement)) return false;
	let current: HTMLElement | null = element;
	while (current) {
		const style = current.ownerDocument.defaultView?.getComputedStyle(current);
		if (style?.display === 'none' || style?.visibility === 'hidden') return true;
		current = current.parentElement;
	}
	return false;
}

function queryElements(root: ParentNode, selector: string): HTMLElement[] {
	return [...root.querySelectorAll<HTMLElement>(selector)];
}

function requiresAccessibleName(element: HTMLElement): boolean {
	const tag = element.tagName.toLowerCase();
	if (tag === 'input') {
		const type = (element as HTMLInputElement).type;
		return type !== 'hidden';
	}
	return true;
}

function isFocusableControl(element: HTMLElement): boolean {
	if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) return !element.disabled;
	if (element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) return !element.disabled;
	if (element.getAttribute('aria-disabled') === 'true') return false;
	return true;
}

function visibleText(element: Element): string {
	let output = '';
	for (const node of element.childNodes) {
		if (node.nodeType === Node.TEXT_NODE) {
			output += node.textContent ?? '';
			continue;
		}
		if (!(node instanceof Element)) continue;
		if (node.getAttribute('aria-hidden') === 'true') continue;
		if (node instanceof HTMLElement) {
			const style = node.ownerDocument.defaultView?.getComputedStyle(node);
			if (style?.display === 'none' || style?.visibility === 'hidden') continue;
		}
		output += visibleText(node);
	}
	return output;
}

function selectorFor(element: Element): string {
	const pieces: string[] = [];
	let current: Element | null = element;
	while (current && pieces.length < 4) {
		let piece = current.tagName.toLowerCase();
		if (current.id) {
			piece += `#${current.id}`;
			pieces.unshift(piece);
			break;
		}
		const attr = firstDiagnosticAttribute(current);
		if (attr) piece += `[${attr}="${current.getAttribute(attr) ?? ''}"]`;
		pieces.unshift(piece);
		current = current.parentElement;
	}
	return pieces.join(' > ');
}

function firstDiagnosticAttribute(element: Element): string | null {
	for (const attr of [
		'data-editor-clone-command-palette-action',
		'data-editor-clone-block-toolbar-action',
		'data-editor-clone-floating-toolbar',
		'data-editor-clone-contextual-toolbar',
		'data-editor-clone-editor-ui',
		'role',
		'aria-label',
	]) {
		if (element.hasAttribute(attr)) return attr;
	}
	return null;
}

function cssEscape(value: string): string {
	return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, '\\$&');
}
