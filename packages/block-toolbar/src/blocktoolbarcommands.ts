// SPDX-License-Identifier: MIT

import { Command, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	findCurrentRootBlock,
	getSelectedRootBlocks,
	isSelectableRootBlock,
	selectRootBlocks,
} from '@editor-clone/block-selection';
import { uid } from '@editor-clone/utils';
import {
	BLOCK_LINK_ID_ATTRIBUTE,
	BLOCK_LINK_ID_PREFIX,
	BLOCK_TOOLBAR_COPY_LINK_COMMAND,
	BLOCK_TOOLBAR_DUPLICATE_COMMAND,
} from './constants.js';
import type { CopyBlockLinkOptions } from './types.js';

/** Duplicates the current or selected root block(s), then selects the cloned block range. */
export class DuplicateBlockCommand extends Command {
	override execute(target?: unknown): model.Element[] {
		const editor = this.editor;
		if (!editor) return [];
		const blocks = selectedOrTargetBlocks(editor, target);
		if (blocks.length === 0) return [];
		const clones: model.Element[] = [];
		editor.model.change(writer => {
			const live = blocks.filter(block => isSelectableRootBlock(editor.model.schema, block) && block.parent);
			if (live.length === 0) return;
			const root = live[0]!.parent as model.RootElement;
			let offset = live[live.length - 1]!.endOffset ?? root.maxOffset;
			for (const block of live) {
				const clone = writer.cloneElement(block, true);
				stripBlockLinkId(clone);
				writer.insert(clone, root, offset);
				clones.push(clone);
				offset += clone.offsetSize;
			}
			selectRootBlocks(writer, clones);
		});
		refreshCommands(editor);
		return clones;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return selectedOrTargetBlocks(editor).length > 0;
	}
}

/** Ensures a stable block id exists and returns the href copied by the UI. */
export class CopyBlockLinkCommand extends Command {
	override execute(options: CopyBlockLinkOptions = {}): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const block = resolveBlockTarget(editor, options.target);
		if (!block || !isSelectableRootBlock(editor.model.schema, block)) return null;
		let id = normalizeBlockLinkId(block.getAttribute(BLOCK_LINK_ID_ATTRIBUTE));
		editor.model.change(writer => {
			if (!id) {
				id = createBlockLinkId();
				writer.setAttribute(BLOCK_LINK_ID_ATTRIBUTE, id, block);
			}
		});
		refreshCommands(editor);
		return formatBlockLink(id!, options.baseUrl);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		return Boolean(editor && resolveBlockTarget(editor));
	}

	protected _getValue(): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const block = resolveBlockTarget(editor);
		return block ? normalizeBlockLinkId(block.getAttribute(BLOCK_LINK_ID_ATTRIBUTE)) : null;
	}
}

export function selectedOrTargetBlocks(editor: Editor, target?: unknown): model.Element[] {
	const selected = getSelectedRootBlocks(editor.model.selection, editor.model.schema);
	if (selected.length > 0 && target === undefined) return selected;
	const block = resolveBlockTarget(editor, target);
	return block ? [block] : [];
}

export function createBlockLinkId(): string {
	return `${BLOCK_LINK_ID_PREFIX}${uid()}`;
}

export function normalizeBlockLinkId(input: unknown): string | null {
	if (typeof input !== 'string') return null;
	const value = input.trim().replace(/^#/, '');
	if (!value.startsWith(BLOCK_LINK_ID_PREFIX)) return null;
	const normalized = value.replace(/[^A-Za-z0-9_.:-]+/g, '-');
	return normalized.length > BLOCK_LINK_ID_PREFIX.length ? normalized : null;
}

export function formatBlockLink(id: string, baseUrl?: string | null): string {
	const hash = `#${id}`;
	if (!baseUrl) return hash;
	try {
		const url = new URL(baseUrl, globalThis.location?.href ?? 'http://localhost/');
		url.hash = id;
		return url.toString();
	} catch {
		return hash;
	}
}

function resolveBlockTarget(editor: Editor, target?: unknown): model.Element | null {
	const root = editor.model.getRoot('main');
	if (!root) return null;
	if (target instanceof model.Element && isSelectableRootBlock(editor.model.schema, target)) return target;
	if (Number.isInteger(target)) {
		const child = root.getChild(target as number);
		return isSelectableRootBlock(editor.model.schema, child) ? child : null;
	}
	if (typeof target === 'object' && target !== null && 'index' in target) {
		const index = (target as { readonly index?: unknown }).index;
		if (Number.isInteger(index)) {
			const child = root.getChild(index as number);
			return isSelectableRootBlock(editor.model.schema, child) ? child : null;
		}
	}
	return findCurrentRootBlock(editor.model.selection, editor.model.schema);
}

function stripBlockLinkId(node: model.Node): void {
	(node as unknown as { _removeAttribute(key: string): boolean })._removeAttribute(BLOCK_LINK_ID_ATTRIBUTE);
	if (!(node instanceof model.Element)) return;
	for (const child of node.getChildren()) stripBlockLinkId(child);
}

function refreshCommands(editor: Editor): void {
	for (const [, command] of editor.commands) command.refresh();
}

export const blockToolbarCommandNames = [BLOCK_TOOLBAR_DUPLICATE_COMMAND, BLOCK_TOOLBAR_COPY_LINK_COMMAND] as const;
