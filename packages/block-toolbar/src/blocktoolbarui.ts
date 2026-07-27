// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import {
	DELETE_SELECTED_BLOCKS_COMMAND,
	MOVE_SELECTED_BLOCKS_DOWN_COMMAND,
	MOVE_SELECTED_BLOCKS_UP_COMMAND,
	SELECT_BLOCK_COMMAND,
	findCurrentRootBlock,
	isSelectableRootBlock,
} from '@editor-clone/block-selection';
import { DragHandle } from '@editor-clone/drag-handle';
import { priorities } from '@editor-clone/utils';
import BlockToolbarEditing from './blocktoolbarediting.js';
import { isModalDialogOpen, translate } from '@editor-clone/ui';
import BlockToolbarView, { type BlockToolbarAction } from './blocktoolbarview.js';
import {
	BLOCK_TOOLBAR_COPY_LINK_COMMAND,
	BLOCK_TOOLBAR_DUPLICATE_COMMAND,
	BLOCK_TOOLBAR_UI_PLUGIN,
	DEFAULT_BLOCK_TOOLBAR_TYPES,
	FOCUS_BLOCK_TOOLBAR_KEYSTROKE,
} from './constants.js';
import { installBlockToolbarStyles } from './styles.js';
import type {
	BlockToolbarConfig,
	BlockToolbarConfigInput,
	BlockToolbarTarget,
	BlockToolbarTypeOption,
} from './types.js';

type EditorWithEditableUI = Editor & {
	readonly ui?: {
		readonly view?: {
			readonly element?: HTMLElement | null;
			readonly editable?: { readonly element?: HTMLElement | null } | null;
			readonly editableView?: { readonly element?: HTMLElement | null } | null;
		};
	};
};

type RendererAccess = {
	_getDomRoot(): HTMLElement | null;
};

type ViewDocumentWithRenderer = view.ViewDocument & {
	_getRenderer?(): RendererAccess | null;
};

type ViewElementWithDom = view.ViewElement & {
	readonly _domElement?: HTMLElement | null;
};

/** Mounts and synchronizes the current-block toolbar rail. */
export default class BlockToolbarUI extends Plugin {
	static override readonly pluginName = BLOCK_TOOLBAR_UI_PLUGIN;
	static override readonly requires = [BlockToolbarEditing, DragHandle];

	private _view: BlockToolbarView | null = null;
	private _container: HTMLElement | null = null;
	private _currentTarget: BlockToolbarTarget | null = null;
	private _mounted = false;
	private _syncScheduled = false;
	private readonly _onViewportChanged = (): void => this._scheduleSync();

	override init(): void {
		installBlockToolbarStyles();
		this.editor.config.define({
			blockToolbar: {
				enabled: true,
				container: null,
				offset: 8,
				types: [...DEFAULT_BLOCK_TOOLBAR_TYPES],
			} satisfies BlockToolbarConfig,
		});

		this.editor.keystrokes.set(
			FOCUS_BLOCK_TOOLBAR_KEYSTROKE,
			(_event, cancel) => {
				if (this.editor.editing.view.isComposing) return false;
				if (isModalDialogOpen(this._container)) return false;
				if (!this._view?.isOpen) this._syncNow();
				if (!this._view?.isOpen) return false;
				this._view.focus();
				cancel();
				return true;
			},
			{ priority: 'high' },
		);

		this.listenTo(this.editor.editing.view, 'keydown', (evt, ...args) => {
			const event = args[0] as KeyboardEvent;
			if (event.isComposing || this.editor.editing.view.isComposing || event.key !== 'Escape') return;
			if (!this._view?.isOpen) return;
			event.preventDefault();
			evt.stop();
			this._closeAndFocusEditable();
		});
	}

	override afterInit(): void {
		if (readBlockToolbarConfig(this.editor.config.get('blockToolbar')) === false) return;
		this._mount();
		this.listenTo(this.editor, 'ready', () => this._mount());
	}

	override destroy(): void {
		globalThis.removeEventListener?.('resize', this._onViewportChanged);
		globalThis.removeEventListener?.('scroll', this._onViewportChanged, true);
		this._container?.removeEventListener('load', this._onViewportChanged, true);
		this._view?.destroy();
		this._view = null;
		this._container = null;
		this._currentTarget = null;
		this._mounted = false;
		super.destroy();
	}

	focus(): boolean {
		if (!this._view?.isOpen) this._syncNow();
		if (!this._view?.isOpen) return false;
		this._view.focus();
		return true;
	}

	close(): void {
		this._view?.close();
		this._currentTarget = null;
	}

	get view(): BlockToolbarView | null {
		return this._view;
	}

	private _mount(): void {
		if (this._mounted) return;
		const container = this._resolveContainer();
		if (!container) return;
		this._container = container;
		this._mounted = true;
		ensurePositionedContainer(container);
		container.addEventListener('load', this._onViewportChanged, true);
		const view = this._ensureView();
		if (!view.isRendered) view.render();

		this.listenTo(this.editor.model.selection, 'change:range', () => this._scheduleSync());
		this.listenTo(this.editor.model, 'change:data', () => this._scheduleSync());
		this.listenTo(this.editor.editing.view, 'change:isComposing', (_info, isComposing) => {
			if (isComposing) this.close();
			else this._scheduleSync();
		});
		this.listenTo(
			this.editor.editing.view,
			'mousemove',
			(_evt, ...args) => this._openFromPointer(args[0] as MouseEvent),
			{ priority: priorities.low },
		);
		this.listenTo(this.editor.editing.view, 'focusin', () => this._scheduleSync(), { priority: priorities.low });
		globalThis.addEventListener?.('resize', this._onViewportChanged);
		globalThis.addEventListener?.('scroll', this._onViewportChanged, true);
		this._scheduleSync();
	}

	private _ensureView(): BlockToolbarView {
		if (this._view && !this._view.isDestroyed) return this._view;
		const view = new BlockToolbarView(this.editor.locale, this._resolveTypeOptions());
		view.on('execute', (_info, action) => this._executeAction(action as BlockToolbarAction));
		view.on('type', (_info, value) => this._convertCurrentBlock(String(value)));
		view.on('escape', () => this._closeAndFocusEditable());
		this._view = view;
		return view;
	}

	private _scheduleSync(): void {
		if (this._syncScheduled) return;
		this._syncScheduled = true;
		queueMicrotask(() => {
			this._syncScheduled = false;
			this._syncNow();
		});
	}

	private _syncNow(): void {
		const config = readBlockToolbarConfig(this.editor.config.get('blockToolbar'));
		if (config === false || config.enabled === false || this.editor.editing.view.isComposing) {
			this.close();
			return;
		}
		const block = findCurrentRootBlock(this.editor.model.selection, this.editor.model.schema);
		const target = block ? this._targetForBlock(block) : null;
		if (!target) {
			this.close();
			return;
		}
		this._openTarget(target, config);
	}

	private _openFromPointer(event: MouseEvent): void {
		if (this.editor.editing.view.isComposing) return;
		const config = readBlockToolbarConfig(this.editor.config.get('blockToolbar'));
		if (config === false || config.enabled === false) return;
		const target = this._targetFromPointer(event);
		if (!target) return;
		this._openTarget(target, config);
	}

	private _openTarget(target: BlockToolbarTarget, config: BlockToolbarConfig): void {
		const container = this._container ?? this._resolveContainer();
		if (!container) return;
		this._container = container;
		ensurePositionedContainer(container);
		this._currentTarget = target;
		const view = this._ensureView();
		if (!view.isRendered) view.render();
		if (view.element && !view.element.parentNode) container.appendChild(view.element);
		view.open({
			rect: target.rect,
			containerRect: nonZeroRect(container.getBoundingClientRect(), 0, 0, 1024, 768),
			viewportWidth: globalThis.innerWidth || 1024,
			viewportHeight: globalThis.innerHeight || 768,
			offset: normalizeOffset(config.offset),
			blockName: target.block.name,
			blockIndex: target.blockIndex,
		});
	}

	private _executeAction(action: BlockToolbarAction): void {
		const target = this._liveCurrentTarget();
		if (!target) return;
		this.editor.execute(SELECT_BLOCK_COMMAND, target.block);
		if (action === 'select') {
			this._scheduleSync();
			return;
		}
		if (action === 'duplicate') this.editor.execute(BLOCK_TOOLBAR_DUPLICATE_COMMAND);
		else if (action === 'delete') this.editor.execute(DELETE_SELECTED_BLOCKS_COMMAND);
		else if (action === 'moveUp') this.editor.execute(MOVE_SELECTED_BLOCKS_UP_COMMAND);
		else if (action === 'moveDown') this.editor.execute(MOVE_SELECTED_BLOCKS_DOWN_COMMAND);
		else if (action === 'copyLink') {
			const link = this.editor.execute(BLOCK_TOOLBAR_COPY_LINK_COMMAND, {
				target: target.block,
				baseUrl: globalThis.location?.href ?? null,
			}) as string | null;
			if (link && this._view?.element) {
				this._view.element.dataset.editorCloneBlockToolbarLastLink = link;
				void writeTextToClipboard(link);
			}
		}
		this._scheduleSync();
	}

	private _convertCurrentBlock(value: string): void {
		const target = this._liveCurrentTarget();
		if (!target) return;
		this.editor.execute(SELECT_BLOCK_COMMAND, target.block);
		const command = this.editor.commands.get('heading');
		command?.refresh();
		if (command?.isEnabled) this.editor.execute('heading', { value });
		this._scheduleSync();
	}

	private _liveCurrentTarget(): BlockToolbarTarget | null {
		const current = this._currentTarget;
		if (current?.block.parent && isSelectableRootBlock(this.editor.model.schema, current.block)) return current;
		const block = findCurrentRootBlock(this.editor.model.selection, this.editor.model.schema);
		return block ? this._targetForBlock(block) : null;
	}

	private _targetForBlock(block: model.Element): BlockToolbarTarget | null {
		const root = block.parent;
		if (!(root instanceof model.RootElement) || !isSelectableRootBlock(this.editor.model.schema, block))
			return null;
		const blockIndex = root.getChildIndex(block);
		if (blockIndex === null) return null;
		return { block, blockIndex, rect: this._rectForBlock(block, blockIndex) };
	}

	private _targetFromPointer(event: MouseEvent): BlockToolbarTarget | null {
		const root = this.editor.model.getRoot('main');
		if (!root) return null;
		const targetNode = typeof Node !== 'undefined' && event.target instanceof Node ? event.target : null;
		for (const child of root.getChildren()) {
			if (!isSelectableRootBlock(this.editor.model.schema, child)) continue;
			const index = root.getChildIndex(child);
			if (index === null) continue;
			const domElement = this._domElementForBlock(child);
			if (!domElement) continue;
			const rect = domElement.getBoundingClientRect();
			if (targetNode && domElement.contains(targetNode)) return { block: child, blockIndex: index, rect };
			if (isZeroLayoutRect(rect)) continue;
			if (event.clientY >= rect.top && event.clientY <= rect.bottom) {
				return { block: child, blockIndex: index, rect };
			}
		}
		return null;
	}

	private _rectForBlock(block: model.Element, blockIndex: number): DOMRectReadOnly {
		const domElement = this._domElementForBlock(block);
		const rect = domElement?.getBoundingClientRect();
		if (rect && !isZeroLayoutRect(rect)) return rect;
		const editable = resolveEditableElement(this.editor);
		const editableRect = nonZeroRect(editable?.getBoundingClientRect(), 0, 0, 720, 320);
		return new DOMRect(
			editableRect.left + 24,
			editableRect.top + 12 + blockIndex * 34,
			Math.max(96, editableRect.width - 48),
			28,
		);
	}

	private _domElementForBlock(block: model.Element): HTMLElement | null {
		const renderer = (this.editor.editing.view as ViewDocumentWithRenderer)._getRenderer?.() ?? null;
		const domRoot = renderer?._getDomRoot() ?? null;
		const viewElement = this.editor.editing.mapper.toViewElement(block);
		const domElement = viewElement ? ((viewElement as ViewElementWithDom)._domElement ?? null) : null;
		if (!domElement) return null;
		if (domRoot && !domRoot.contains(domElement)) return null;
		return domElement;
	}

	private _resolveTypeOptions(): BlockToolbarTypeOption[] {
		const config = readBlockToolbarConfig(this.editor.config.get('blockToolbar'));
		const source = config === false ? DEFAULT_BLOCK_TOOLBAR_TYPES : (config.types ?? DEFAULT_BLOCK_TOOLBAR_TYPES);
		const options: BlockToolbarTypeOption[] = [];
		const seen = new Set<string>();
		for (const item of source) {
			const option = normalizeTypeOption(item);
			if (!option || seen.has(option.model)) continue;
			if (option.model !== 'paragraph' && !this.editor.model.schema.isRegistered(option.model)) continue;
			seen.add(option.model);
			options.push(option);
		}
		if (!options.some(option => option.model === 'paragraph'))
			options.unshift({ model: 'paragraph', label: translate(this.editor.locale, 'Paragraph') });
		return options;
	}

	private _closeAndFocusEditable(): void {
		this.close();
		if (!this.editor.editing.view.isComposing) resolveEditableElement(this.editor)?.focus();
	}

	private _resolveContainer(): HTMLElement | null {
		const config = readBlockToolbarConfig(this.editor.config.get('blockToolbar'));
		if (config !== false && config.container) return config.container;
		const editable = resolveEditableElement(this.editor);
		return editable?.parentElement ?? resolveEditorUIElement(this.editor) ?? null;
	}
}

export function readBlockToolbarConfig(input: unknown): false | BlockToolbarConfig {
	if (input === false) return false;
	const config = (input ?? {}) as BlockToolbarConfigInput;
	if (config === false || !config) return {};
	return config;
}

export function normalizeOffset(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 8;
}

function normalizeTypeOption(input: unknown): BlockToolbarTypeOption | null {
	if (typeof input === 'string') return normalizeTypeOption({ model: input, label: labelForModel(input) });
	if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
	const record = input as Record<string, unknown>;
	const modelName = typeof record.model === 'string' ? record.model.trim() : '';
	if (!/^(?:paragraph|heading[1-6])$/.test(modelName)) return null;
	const label =
		typeof record.label === 'string' && record.label.trim() ? record.label.trim() : labelForModel(modelName);
	return { model: modelName, label };
}

function labelForModel(modelName: string): string {
	if (modelName === 'paragraph') return 'Paragraph';
	return `Heading ${modelName.slice(-1)}`;
}

function resolveEditableElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.editableView?.element ?? candidate.ui?.view?.editable?.element ?? null;
}

function resolveEditorUIElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.element ?? null;
}

function ensurePositionedContainer(container: HTMLElement): void {
	if (container.style.position) return;
	const computed = globalThis.getComputedStyle?.(container).position;
	if (computed && computed !== 'static') return;
	container.style.position = 'relative';
}

function nonZeroRect(
	rect: DOMRectReadOnly | undefined | null,
	left: number,
	top: number,
	width: number,
	height: number,
): DOMRectReadOnly {
	return rect && !isZeroLayoutRect(rect) ? rect : new DOMRect(left, top, width, height);
}

function isZeroLayoutRect(rect: DOMRectReadOnly): boolean {
	return (
		rect.left === 0 &&
		rect.top === 0 &&
		rect.right === 0 &&
		rect.bottom === 0 &&
		rect.width === 0 &&
		rect.height === 0
	);
}

async function writeTextToClipboard(text: string): Promise<void> {
	try {
		await globalThis.navigator?.clipboard?.writeText?.(text);
	} catch {
		// Clipboard permission is browser-policy dependent; the command already returned the link and the
		// toolbar records it on data-editor-clone-block-toolbar-last-link for deterministic verification.
	}
}
