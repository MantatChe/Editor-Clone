// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { readAutoTextTransformConfig, type ResolvedAutoTextTransformConfig } from './config.js';
import { matchAutoTextTransform } from './matchers.js';
import {
	collectReplacementAttributes,
	collectTextBeforePosition,
	modelOffsetAtTextOffset,
	selectionIsInCodeContext,
	textRangeContainsCode,
} from './modeltext.js';

/** Applies automatic text transformations after text input. */
export default class AutoTextTransformEditing extends Plugin {
	static override readonly pluginName = 'AutoTextTransformEditing';
	static override readonly requires = [ParagraphEditing];

	private _applying = false;
	private _lastTransformation: LastTransformation | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			autoTextTransform: {
				enabled: true,
				transformations: {},
				extra: [],
			},
		});

		const config = readAutoTextTransformConfig(editor.config.get('autoTextTransform'), editor.config.get('typing.transformations'));
		if (!config.enabled) return;

		this.listenTo(
			editor.editing.view,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				if (!this._tryRevertLastTransformation(event)) return;
				event.preventDefault();
				evt.stop();
			},
			{ priority: priorities.high },
		);

		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			if (!shouldCheckAutoTextTransform(args[0] as model.ChangeDataPayload | undefined, config)) return;
			if (this._applying || editor.editing.view.isComposing) return;
			const selection = editor.model.selection;
			if (!selection.isCollapsed) return;
			if (selectionIsInCodeContext(selection, editor.model.schema)) return;

			const position = selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			if (!editor.model.schema.checkChild(position.parent, '$text')) return;

			const before = collectTextBeforePosition(position);
			if (before === null) return;

			const match = matchAutoTextTransform(before.text, config);
			if (!match) return;
			if (textRangeContainsCode(before, match.start, match.end)) return;

			const start = modelOffsetAtTextOffset(before, match.start);
			const end = modelOffsetAtTextOffset(before, match.end);
			if (start === null || end === null) return;
			const original = before.text.slice(match.start, match.end);

			this._applyMatch(position.parent, start, end, match.replacement, original);
		});
	}

	private _applyMatch(parent: model.Element, start: number, end: number, replacement: string, original: string): void {
		const editor = this.editor;
		this._applying = true;
		editor.model.enqueueChange(writer => {
			const attributes = collectReplacementAttributes(parent, end);
			const startPosition = model.Position.fromParentAndOffset(parent, start);
			const endPosition = model.Position.fromParentAndOffset(parent, end);
			writer.remove(new model.Range(startPosition, endPosition));
			writer.insertText(replacement, attributes, parent, start);
			writer.setSelection(model.Position.fromParentAndOffset(parent, start + replacement.length));
			this._lastTransformation = {
				parent,
				start,
				end: start + replacement.length,
				original,
				replacement,
			};
		});
		queueMicrotask(() => {
			this._applying = false;
		});
	}

	private _tryRevertLastTransformation(event: InputEvent): boolean {
		if (
			event.isComposing ||
			this.editor.editing.view.isComposing ||
			(event.inputType !== 'deleteContentBackward' &&
				event.inputType !== 'deleteWordBackward' &&
				event.inputType !== 'deleteSoftLineBackward')
		) {
			return false;
		}

		const record = this._lastTransformation;
		if (!record?.parent.parent) return false;

		const selection = this.editor.model.selection;
		if (!selection.isCollapsed) return false;
		const position = selection.getFirstPosition();
		if (!position || position.parent !== record.parent) return false;

		const replacementText = textInModelOffsetRange(record.parent, record.start, record.end);
		if (replacementText !== record.replacement) return false;

		let suffix = '';
		let removeEnd = record.end;
		if (position.offset === record.end + 1) {
			const next = textInModelOffsetRange(record.parent, record.end, record.end + 1);
			if (!/^\s$/.test(next)) return false;
			suffix = next;
			removeEnd = record.end + 1;
		} else if (position.offset !== record.end) {
			return false;
		}

		this._applying = true;
		this.editor.model.change(writer => {
			writer.remove(
				new model.Range(
					model.Position.fromParentAndOffset(record.parent, record.start),
					model.Position.fromParentAndOffset(record.parent, removeEnd),
				),
			);
			writer.insertText(record.original + suffix, {}, record.parent, record.start);
			writer.setSelection(model.Position.fromParentAndOffset(record.parent, record.start + record.original.length + suffix.length));
		});
		this._lastTransformation = null;
		queueMicrotask(() => {
			this._applying = false;
		});
		return true;
	}
}

interface LastTransformation {
	readonly parent: model.Element;
	readonly start: number;
	readonly end: number;
	readonly original: string;
	readonly replacement: string;
}

function textInModelOffsetRange(parent: model.Element, start: number, end: number): string {
	let out = '';
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const childStart = child.startOffset ?? 0;
		const childEnd = childStart + child.data.length;
		if (childEnd <= start) continue;
		if (childStart >= end) break;
		out += child.data.slice(Math.max(0, start - childStart), Math.min(child.data.length, end - childStart));
	}
	return out;
}

function shouldCheckAutoTextTransform(
	payload: model.ChangeDataPayload | undefined,
	config: ResolvedAutoTextTransformConfig,
): boolean {
	if (payload?.isUndoRedo) return false;
	if (!payload || payload.isDocumentReset) return true;
	const text = payload.inputText;
	if (text === null || text === undefined) return false;
	if (config.extra.length > 0) return text.length > 0;
	// Rules end with ), ., space, quotes, dash, slash+digit fractions, or digits.
	return /[\s)."'\/\-0-9]/.test(text);
}
