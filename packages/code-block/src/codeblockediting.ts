// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import type { conversion } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import CodeBlockCommand from './codeblockcommand.js';
import CodeBlockMetadataCommand from './codeblockmetadatacommand.js';
import {
	CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE,
	CODE_BLOCK_DATA_TITLE_ATTRIBUTE,
	CODE_BLOCK_INDENT,
	CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE,
	CODE_BLOCK_METADATA_COMMAND,
	CODE_BLOCK_MODEL,
	CODE_BLOCK_TITLE_ATTRIBUTE,
	CODE_BLOCK_VIEW_CODE,
	CODE_BLOCK_VIEW_PRE,
	DEFAULT_CODE_BLOCK_LANGUAGE,
} from './constants.js';
import {
	normalizeCodeBlockLanguage,
	readCodeBlockLanguages,
	readCodeBlockWrapText,
	readLanguageFromClass,
} from './codeblockconfig.js';
import {
	collectViewText,
	dedentCodeBlockSelection,
	findCodeBlockAtPosition,
	findDescendantElement,
	indentCodeBlockSelection,
	insertTextIntoCodeBlock,
} from './codeblockutils.js';
import {
	CODE_SYNTAX_TOKEN_COLORS,
	CODE_SYNTAX_TOKEN_KINDS,
	tokenizeCodeSyntax,
	type CodeSyntaxToken,
	type CodeSyntaxTokenKind,
} from './syntax/tokens.js';
import CodeBlockMetadataController from './metadata/codeblockmetadatacontroller.js';
import { DEFAULT_CODE_BLOCK_METADATA_CONFIG } from './metadata/codeblockmetadataoptions.js';
import { installCodeBlockMetadataStyles } from './metadata/codeblockmetadatastyles.js';
import { normalizeCodeBlockLineNumbers, normalizeCodeBlockTitle } from './metadata/codeblockmetadatautils.js';

interface TextSegment {
	readonly node: globalThis.Text;
	readonly start: number;
	readonly end: number;
}

interface HighlightLike {
	add(range: globalThis.Range): HighlightLike;
}

type HighlightConstructor = new () => HighlightLike;

interface CssHighlightRegistry {
	set(name: string, highlight: HighlightLike): void;
	delete(name: string): boolean;
}

interface HighlightCapableWindow extends Window {
	Highlight?: HighlightConstructor;
	CSS?: {
		highlights?: CssHighlightRegistry;
	};
}

const MAX_HIGHLIGHT_RANGES = 2000;

let highlightInstanceCounter = 0;

/** Registers code block schema, conversion, command, and code-oriented keystrokes. */
export default class CodeBlockEditing extends Plugin {
	static override readonly pluginName = 'CodeBlockEditing';
	static override readonly requires = [ParagraphEditing];

	private readonly _highlightPrefix = `editor-code-${++highlightInstanceCounter}`;
	private readonly _metadataController = new CodeBlockMetadataController(this.editor);
	private _highlightDocument: globalThis.Document | null = null;
	private _syntaxHighlightScheduled = false;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			codeBlock: {
				languages: readCodeBlockLanguages(editor),
				wrapText: true,
				metadata: DEFAULT_CODE_BLOCK_METADATA_CONFIG,
			},
		});
		const wrapText = readCodeBlockWrapText(editor);

		editor.model.schema.register(CODE_BLOCK_MODEL, {
			inheritAllFrom: '$block',
			allowAttributes: ['language', CODE_BLOCK_TITLE_ATTRIBUTE, CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE],
		});

		editor.conversion.upcast.onElement(
			CODE_BLOCK_VIEW_PRE,
			({ element, consumable }) => {
				if (!consumable.consume(element, 'name')) return null;
				const code = findDescendantElement(element, CODE_BLOCK_VIEW_CODE);
				const textRoot = code ?? element;
				const language = normalizeCodeBlockLanguage(
					code ? readLanguageFromClass(code.getAttribute('class')) : DEFAULT_CODE_BLOCK_LANGUAGE,
				);
				const text = collectViewText(textRoot);
				const title = normalizeCodeBlockTitle(element.getAttribute(CODE_BLOCK_DATA_TITLE_ATTRIBUTE));
				const lineNumbers = normalizeCodeBlockLineNumbers(
					element.getAttribute(CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE),
				);
				return {
					name: CODE_BLOCK_MODEL,
					attributes: {
						language,
						...(title ? { [CODE_BLOCK_TITLE_ATTRIBUTE]: title } : {}),
						...(lineNumbers ? { [CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE]: true } : {}),
					},
					children: text ? [{ type: 'text', data: text }] : [],
				};
			},
			priorities.high,
		);

		registerCodeBlockDowncast(editor.conversion.dataDowncast, 'data', wrapText);
		registerCodeBlockDowncast(editor.conversion.editingDowncast, 'editing', wrapText);

		editor.addCommand('codeBlock', new CodeBlockCommand());
		editor.addCommand(CODE_BLOCK_METADATA_COMMAND, new CodeBlockMetadataCommand());
		installCodeBlockMetadataStyles();
		this._registerCodeBlockInputHandling();
		this._registerCodeBlockSyntaxHighlighting();
		this._registerCodeBlockMetadataOverlay();
	}

	override destroy(): void {
		this._metadataController.destroy();
		this._clearSyntaxHighlights();
		super.destroy();
	}

	private _registerCodeBlockInputHandling(): void {
		const viewDocument = this.editor.editing.view;

		this.listenTo(
			viewDocument,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				if (event.inputType !== 'insertParagraph') return;
				if (!findCodeBlockAtPosition(this.editor.model.selection.getFirstPosition())) return;
				event.preventDefault();
				evt.stop();
				this.editor.model.change(writer => {
					insertTextIntoCodeBlock(writer, this.editor.model.selection, '\n');
				});
			},
			{ priority: priorities.high },
		);

		this.listenTo(
			viewDocument,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.isComposing || viewDocument.isComposing) return;
				if (event.key === 'Enter') {
					if (!findCodeBlockAtPosition(this.editor.model.selection.getFirstPosition())) return;
					// Let beforeinput perform the actual newline insertion, but stop the
					// generic Enter plugin from splitting code blocks on keydown first.
					evt.stop();
					return;
				}
				if (event.key !== 'Tab') return;
				if (!findCodeBlockAtPosition(this.editor.model.selection.getFirstPosition())) return;
				event.preventDefault();
				evt.stop();
				this.editor.model.change(writer => {
					if (event.shiftKey) dedentCodeBlockSelection(writer, this.editor.model.selection);
					else indentCodeBlockSelection(writer, this.editor.model.selection);
				});
			},
			{ priority: priorities.high },
		);
	}

	private _registerCodeBlockSyntaxHighlighting(): void {
		const viewDocument = this.editor.editing.view;

		this.listenTo(viewDocument, 'change', () => this._scheduleSyntaxHighlighting());
		this.listenTo(this.editor.model, 'change:data', () => this._scheduleSyntaxHighlighting());
		this.listenTo(viewDocument, 'change:isComposing', (_evt, ...args) => {
			if (args[0] === false) this._scheduleSyntaxHighlighting();
		});
	}

	private _registerCodeBlockMetadataOverlay(): void {
		const viewDocument = this.editor.editing.view;

		this.listenTo(viewDocument, 'change', () => this._metadataController.scheduleRefresh());
		this.listenTo(this.editor.model, 'change:data', () => this._metadataController.scheduleRefresh());
		this.listenTo(this.editor.model.selection, 'change:range', () => this._metadataController.scheduleRefresh());
		this.listenTo(viewDocument, 'change:isComposing', (_evt, ...args) => {
			if (args[0] === false) this._metadataController.scheduleRefresh();
		});
	}

	private _scheduleSyntaxHighlighting(): void {
		if (this._syntaxHighlightScheduled) return;
		this._syntaxHighlightScheduled = true;
		queueMicrotask(() => {
			const root = this._getEditableDomRoot();
			const win = root?.ownerDocument.defaultView as HighlightCapableWindow | null | undefined;
			const run = () => {
				this._syntaxHighlightScheduled = false;
				this._applySyntaxHighlights();
			};
			if (win && typeof win.requestAnimationFrame === 'function') {
				win.requestAnimationFrame(run);
			} else {
				run();
			}
		});
	}

	private _applySyntaxHighlights(): void {
		if (this.editor.editing.view.isComposing) return;

		const root = this._getEditableDomRoot();
		if (!root) return;

		const doc = root.ownerDocument;
		const win = doc.defaultView as HighlightCapableWindow | null;
		const registry = win?.CSS?.highlights;
		const HighlightCtor = win?.Highlight;
		if (!registry || typeof HighlightCtor !== 'function') {
			root.setAttribute('data-code-syntax-highlighting', 'unsupported');
			return;
		}

		if (this._highlightDocument && this._highlightDocument !== doc) {
			this._clearSyntaxHighlights();
		}
		this._highlightDocument = doc;
		root.setAttribute('data-code-syntax-highlighting', 'custom-highlight');
		this._ensureSyntaxHighlightStyles(doc);

		const ranges = new Map<CodeSyntaxTokenKind, globalThis.Range[]>();
		for (const kind of CODE_SYNTAX_TOKEN_KINDS) ranges.set(kind, []);

		let rangeCount = 0;
		for (const pre of root.querySelectorAll<HTMLElement>('pre.editor-code-block[data-language]')) {
			const language = normalizeCodeBlockLanguage(pre.getAttribute('data-language'));
			const text = pre.textContent ?? '';
			const tokens = tokenizeCodeSyntax(language, text);
			if (tokens.length === 0) continue;

			const segments = collectTextSegments(pre);
			for (const token of tokens) {
				if (rangeCount >= MAX_HIGHLIGHT_RANGES) break;
				const range = createDomRangeForToken(doc, segments, token);
				if (!range) continue;
				ranges.get(token.kind)?.push(range);
				rangeCount += 1;
			}
		}

		for (const kind of CODE_SYNTAX_TOKEN_KINDS) {
			const name = this._highlightName(kind);
			const tokenRanges = ranges.get(kind) ?? [];
			if (tokenRanges.length === 0) {
				registry.delete(name);
				continue;
			}
			const highlight = new HighlightCtor();
			for (const range of tokenRanges) highlight.add(range);
			registry.set(name, highlight);
		}
	}

	private _ensureSyntaxHighlightStyles(doc: globalThis.Document): void {
		const id = `${this._highlightPrefix}-styles`;
		if (doc.getElementById(id)) return;
		const style = doc.createElement('style');
		style.id = id;
		style.textContent = CODE_SYNTAX_TOKEN_KINDS.map(
			kind =>
				`::highlight(${this._highlightName(kind)}) { color: var(--editor-code-token-${kind}, ${CODE_SYNTAX_TOKEN_COLORS[kind]}); }`,
		).join('\n');
		doc.head.appendChild(style);
	}

	private _clearSyntaxHighlights(): void {
		const doc = this._highlightDocument;
		if (!doc) return;
		const win = doc.defaultView as HighlightCapableWindow | null;
		const registry = win?.CSS?.highlights;
		if (registry) {
			for (const kind of CODE_SYNTAX_TOKEN_KINDS) registry.delete(this._highlightName(kind));
		}
		doc.getElementById(`${this._highlightPrefix}-styles`)?.remove();
		this._highlightDocument = null;
	}

	private _highlightName(kind: CodeSyntaxTokenKind): string {
		return `${this._highlightPrefix}-${kind}`;
	}

	private _getEditableDomRoot(): HTMLElement | null {
		const viewDocument = this.editor.editing.view as typeof this.editor.editing.view & {
			_getRenderer?: () => { _getDomRoot?: () => HTMLElement | null } | null;
		};
		return viewDocument._getRenderer?.()?._getDomRoot?.() ?? null;
	}
}

function registerCodeBlockDowncast(
	dispatcher: conversion.DowncastDispatcher,
	pipeline: 'data' | 'editing',
	wrapText: boolean,
): void {
	dispatcher.onInsert(
		CODE_BLOCK_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			const modelElement = data.item;
			if (!api.consumable.consume(modelElement, 'name')) return;
			const language = normalizeCodeBlockLanguage(modelElement.getAttribute('language'));
			const pre = api.writer.createContainerElement(
				CODE_BLOCK_VIEW_PRE,
				preAttributes(language, pipeline, readCodeBlockMetadata(modelElement), wrapText),
			);

			if (pipeline === 'data') {
				const code = api.writer.createContainerElement(CODE_BLOCK_VIEW_CODE, {
					class: `language-${language}`,
				});
				api.writer.append(pre, code);
				api.mapper.bindElements(modelElement, pre);
				api.convertChildren(modelElement, code);
				return;
			}

			api.mapper.bindElements(modelElement, pre);
			api.convertChildren(modelElement, pre);
		},
		priorities.high,
	);

	for (const attributeName of ['language', CODE_BLOCK_TITLE_ATTRIBUTE, CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE]) {
		dispatcher.onAttribute(
			attributeName,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					const parent = data.item.parent;
					if (parent instanceof model.Element && parent.name === CODE_BLOCK_MODEL) {
						api.consumable.consume(data.item, `attribute:${attributeName}`);
					}
					return;
				}
				if (!(data.item instanceof model.Element) || data.item.name !== CODE_BLOCK_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${attributeName}`)) return;
				const pre = api.mapper.toViewElement(data.item);
				if (!pre) return;
				const language = normalizeCodeBlockLanguage(data.item.getAttribute('language'));
				syncPreAttributes(api.writer, pre, pipeline, language, readCodeBlockMetadata(data.item), wrapText);
				if (pipeline === 'data' && attributeName === 'language') {
					const code = firstChildElement(pre, CODE_BLOCK_VIEW_CODE);
					if (code) api.writer.setAttribute(code, 'class', `language-${language}`);
				}
			},
			priorities.high,
		);
	}
}

interface CodeBlockMetadataState {
	readonly title: string | null;
	readonly lineNumbers: boolean;
}

function readCodeBlockMetadata(element: model.Element): CodeBlockMetadataState {
	return {
		title: normalizeCodeBlockTitle(element.getAttribute(CODE_BLOCK_TITLE_ATTRIBUTE)),
		lineNumbers: normalizeCodeBlockLineNumbers(element.getAttribute(CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE)),
	};
}

function preAttributes(
	language: string,
	pipeline: 'data' | 'editing',
	metadata: CodeBlockMetadataState,
	wrapText: boolean,
): Record<string, string> | undefined {
	if (pipeline === 'data') {
		const attrs: Record<string, string> = {};
		if (metadata.title) attrs[CODE_BLOCK_DATA_TITLE_ATTRIBUTE] = metadata.title;
		if (metadata.lineNumbers) attrs[CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE] = 'true';
		return Object.keys(attrs).length > 0 ? attrs : undefined;
	}
	return {
		class: codeBlockEditingClass(language, metadata),
		'data-language': language,
		'aria-label': `Code block (${language})`,
		spellcheck: 'false',
		style: codeBlockEditingStyle(metadata, wrapText),
		...(metadata.title ? { [CODE_BLOCK_DATA_TITLE_ATTRIBUTE]: metadata.title } : {}),
		...(metadata.lineNumbers ? { [CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE]: 'true' } : {}),
	};
}

function syncPreAttributes(
	writer: conversion.DowncastConversionApi['writer'],
	pre: view.ViewElement,
	pipeline: 'data' | 'editing',
	language: string,
	metadata: CodeBlockMetadataState,
	wrapText: boolean,
): void {
	const attrs = preAttributes(language, pipeline, metadata, wrapText) ?? {};
	const tracked =
		pipeline === 'data'
			? [CODE_BLOCK_DATA_TITLE_ATTRIBUTE, CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE]
			: [
					'class',
					'data-language',
					'aria-label',
					'spellcheck',
					'style',
					CODE_BLOCK_DATA_TITLE_ATTRIBUTE,
					CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE,
				];
	for (const key of tracked) {
		const value = attrs[key];
		if (value === undefined) writer.removeAttribute(pre, key);
		else writer.setAttribute(pre, key, value);
	}
}

function codeBlockEditingClass(language: string, metadata: CodeBlockMetadataState): string {
	return [
		'editor-code-block',
		`language-${language}`,
		metadata.title ? 'editor-code-block_has-title' : '',
		metadata.lineNumbers ? 'editor-code-block_has-line-numbers' : '',
	]
		.filter(Boolean)
		.join(' ');
}

function codeBlockEditingStyle(metadata: CodeBlockMetadataState, wrapText: boolean): string {
	return [
		wrapText ? 'white-space: break-spaces' : 'white-space: pre',
		wrapText ? 'overflow-wrap:anywhere' : '',
		`tab-size:${CODE_BLOCK_INDENT.length}`,
		'background:var(--editor-code-block-background,#0f172a)',
		'color:var(--editor-code-block-color,#d6deeb)',
		'border:var(--editor-code-block-border,1px solid var(--editor-code-block-border-color,#334155))',
		'border-radius:var(--editor-code-block-border-radius,6px)',
		metadata.title
			? metadata.lineNumbers
				? 'padding:var(--editor-code-block-padding-with-title-and-line-numbers,2.35rem 1rem .75rem 3.35rem)'
				: 'padding:var(--editor-code-block-padding-with-title,2.35rem 1rem .75rem 1rem)'
			: metadata.lineNumbers
				? 'padding:var(--editor-code-block-padding-with-line-numbers,.75rem 1rem .75rem 3.35rem)'
				: 'padding:var(--editor-code-block-padding,.75rem 1rem)',
		'margin:var(--editor-code-block-margin,.75rem 0)',
		'box-shadow:var(--editor-code-block-box-shadow,0 1px 2px rgba(15,23,42,.08))',
		'font-family:var(--editor-code-block-font-family,ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace)',
		'font-size:var(--editor-code-block-font-size,.95em)',
		'line-height:var(--editor-code-block-line-height,1.5)',
		'overflow:auto',
	]
		.filter(Boolean)
		.join(';');
}

function firstChildElement(element: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewElement && child.name === name) return child;
	}
	return null;
}

function collectTextSegments(root: globalThis.Node): TextSegment[] {
	const segments: TextSegment[] = [];
	let offset = 0;
	const walk = (node: globalThis.Node): void => {
		if (node.nodeType === 3) {
			const text = node as globalThis.Text;
			const start = offset;
			offset += text.data.length;
			segments.push({ node: text, start, end: offset });
			return;
		}
		for (const child of Array.from(node.childNodes)) walk(child);
	};
	walk(root);
	return segments;
}

function createDomRangeForToken(
	doc: globalThis.Document,
	segments: readonly TextSegment[],
	token: CodeSyntaxToken,
): globalThis.Range | null {
	if (token.end <= token.start) return null;
	const start = locateOffset(segments, token.start);
	const end = locateOffset(segments, token.end);
	if (!start || !end) return null;
	const range = doc.createRange();
	range.setStart(start.node, start.offset);
	range.setEnd(end.node, end.offset);
	return range;
}

function locateOffset(
	segments: readonly TextSegment[],
	offset: number,
): { node: globalThis.Text; offset: number } | null {
	for (const segment of segments) {
		if (offset < segment.start || offset > segment.end) continue;
		return { node: segment.node, offset: Math.max(0, Math.min(segment.node.data.length, offset - segment.start)) };
	}
	return null;
}
