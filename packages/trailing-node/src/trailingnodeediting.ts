// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { DEFAULT_TRAILING_NODE_BLOCK, TRAILING_NODE_EDITING_PLUGIN } from './constants.js';

export interface TrailingNodeConfig {
	/** Explicit off switch for integrations that load the plugin but own the root landing policy. */
	readonly enabled?: boolean;
	/** Editable block inserted after a terminal block object. Defaults to `paragraph`. */
	readonly block?: string;
	/** Root names that should be normalized. Defaults to every non-graveyard root. */
	readonly roots?: readonly string[];
	/** Terminal object names that should not receive a trailing block. */
	readonly ignore?: readonly string[];
}

type TrailingNodeConfigInput = false | TrailingNodeConfig | undefined;

/** Keeps an editable landing block after terminal root-level block objects. */
export default class TrailingNodeEditing extends Plugin {
	static override readonly pluginName = TRAILING_NODE_EDITING_PLUGIN;
	static override readonly requires = [ParagraphEditing];

	private _unregisterPostFixer: (() => void) | null = null;

	override init(): void {
		this._ensureDefaultConfig();
		this._unregisterPostFixer = this.editor.model.registerPostFixer(writer => this._fixRoots(writer));
	}

	override destroy(): void {
		this._unregisterPostFixer?.();
		this._unregisterPostFixer = null;
		super.destroy();
	}

	private _ensureDefaultConfig(): void {
		if (this.editor.config.get('trailingNode') !== undefined) return;
		this.editor.config.set('trailingNode', {
			enabled: true,
			block: DEFAULT_TRAILING_NODE_BLOCK,
			ignore: [],
		} satisfies TrailingNodeConfig);
	}

	private _fixRoots(writer: model.Writer): boolean {
		const config = readTrailingNodeConfig(this.editor.config.get('trailingNode') as TrailingNodeConfigInput);
		if (!config.enabled) return false;
		if (!this.editor.model.schema.isRegistered(config.block)) return false;

		let changed = false;
		for (const rootName of config.roots ?? this.editor.model.getRootNames()) {
			const root = this.editor.model.getRoot(rootName);
			if (!root) continue;
			changed = ensureTrailingNode(writer, this.editor.model.schema, root, config) || changed;
		}
		return changed;
	}
}

interface NormalizedTrailingNodeConfig {
	readonly enabled: boolean;
	readonly block: string;
	readonly roots?: readonly string[];
	readonly ignore: ReadonlySet<string>;
}

export function readTrailingNodeConfig(input: TrailingNodeConfigInput): NormalizedTrailingNodeConfig {
	if (input === false || input?.enabled === false) {
		return { enabled: false, block: DEFAULT_TRAILING_NODE_BLOCK, ignore: new Set() };
	}
	return {
		enabled: true,
		block: normalizeElementName(input?.block) ?? DEFAULT_TRAILING_NODE_BLOCK,
		roots: normalizeRootNames(input?.roots),
		ignore: new Set(
			(input?.ignore ?? []).map(normalizeElementName).filter((name): name is string => name !== null),
		),
	};
}

function ensureTrailingNode(
	writer: model.Writer,
	schema: model.Schema,
	root: model.RootElement,
	config: NormalizedTrailingNodeConfig,
): boolean {
	if (root.childCount === 0) {
		const block = writer.createElement(config.block);
		writer.append(block, root);
		writer.setSelection(writer.createPositionAt(block, 0));
		return true;
	}

	const last = root.getChild(root.childCount - 1);
	if (!isTerminalBlockObject(schema, last, config.ignore)) return false;
	if (!schema.checkChild(root, config.block)) return false;

	const shouldMoveSelection = shouldMoveSelectionToTrailingNode(writer.model.selection, root, last);
	const block = writer.createElement(config.block);
	writer.append(block, root);
	if (shouldMoveSelection) writer.setSelection(writer.createPositionAt(block, 0));
	return true;
}

function shouldMoveSelectionToTrailingNode(
	selection: model.DocumentSelection,
	root: model.RootElement,
	terminal: model.Node,
): boolean {
	if (!selection.isCollapsed) return false;
	const position = selection.getFirstPosition();
	if (!position) return false;
	let parent: model.Element | model.DocumentFragment;
	try {
		parent = position.parent;
	} catch {
		return true;
	}
	if (parent === terminal) return true;
	if (parent !== root) return false;
	const terminalEnd = terminal.endOffset ?? root.maxOffset;
	return position.offset >= terminalEnd;
}

function isTerminalBlockObject(
	schema: model.Schema,
	node: model.Node | undefined,
	ignoredNames: ReadonlySet<string>,
): node is model.Element {
	return node instanceof model.Element && schema.isObject(node) && !ignoredNames.has(node.name);
}

function normalizeElementName(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const name = value.trim();
	return /^[A-Za-z][A-Za-z0-9_-]*$/.test(name) ? name : null;
}

function normalizeRootNames(value: readonly string[] | undefined): readonly string[] | undefined {
	if (!value) return undefined;
	const names = value.map(normalizeElementName).filter((name): name is string => name !== null);
	return names.length > 0 ? names : undefined;
}
