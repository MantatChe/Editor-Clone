// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	DETAILS_COLLAPSED_ATTRIBUTE,
	DETAILS_CLASS,
	DETAILS_CONTENT_MODEL,
	DETAILS_MODEL,
	DETAILS_SUMMARY_CLASS,
	DETAILS_SUMMARY_MODEL,
	INSERT_DETAILS_COMMAND,
	TOGGLE_DETAILS_COLLAPSE_COMMAND,
} from './constants.js';
import { registerDetailsConversion } from './detailsconversion.js';
import type { DetailsConfig } from './detailsconfig.js';
import { InsertDetailsCommand, ToggleDetailsCollapseCommand, fixDetailsStructure } from './detailscommands.js';
import { installDetailsStyles } from './detailsstyles.js';

/** Registers details schema, conversion, post-fixer, and commands. */
export default class DetailsEditing extends Plugin {
	static override readonly pluginName = 'DetailsEditing';
	static override readonly requires = [ParagraphEditing];

	private _unregisterPostFixer: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;
		editor.config.define({ details: { serializeCollapsed: false } satisfies DetailsConfig });

		schema.register(DETAILS_MODEL, {
			allowIn: ['$root', DETAILS_CONTENT_MODEL],
			allowChildren: [DETAILS_SUMMARY_MODEL, DETAILS_CONTENT_MODEL],
			allowAttributes: DETAILS_COLLAPSED_ATTRIBUTE,
			isBlock: true,
			isContent: true,
			isSelectable: true,
		});
		schema.register(DETAILS_SUMMARY_MODEL, {
			allowIn: DETAILS_MODEL,
			allowChildren: ['$text', '$inlineObject'],
			isLimit: true,
			isContent: true,
		});
		schema.register(DETAILS_CONTENT_MODEL, {
			allowIn: DETAILS_MODEL,
			allowChildren: ['paragraph', DETAILS_MODEL],
			isLimit: true,
			isContent: true,
		});

		schema.setAttributeProperties(DETAILS_COLLAPSED_ATTRIBUTE, { isFormatting: false });
		registerDetailsConversion(editor);
		installDetailsStyles();
		editor.addCommand(INSERT_DETAILS_COMMAND, new InsertDetailsCommand());
		editor.addCommand(TOGGLE_DETAILS_COLLAPSE_COMMAND, new ToggleDetailsCollapseCommand());
		this._registerEditingSummaryToggle();
		this._registerPostFixer();
	}

	override afterInit(): void {
		allowRootBlocksInsideDetailsContent(this.editor.model.schema);
		allowRootBlocksInsideDetailsSummary(this.editor.model.schema);
	}

	override destroy(): void {
		this._unregisterPostFixer?.();
		this._unregisterPostFixer = null;
		super.destroy();
	}

	private _registerPostFixer(): void {
		this._unregisterPostFixer = this.editor.model.registerPostFixer(writer => {
			const root = this.editor.model.getRoot('main');
			if (!root) return false;
			for (const details of collectDetails(root)) {
				if (fixDetailsStructure(writer, details)) return true;
			}
			return false;
		});
	}

	private _registerEditingSummaryToggle(): void {
		this.listenTo(this.editor.editing.view, 'click', (eventInfo, ...args) => {
			const event = args[0] as MouseEvent;
			const target = event.target;
			if (!(target instanceof HTMLElement)) return;
			const summary = target.closest<HTMLElement>(`summary.${DETAILS_SUMMARY_CLASS}`);
			if (!summary) return;
			const detailsDom = summary.closest<HTMLElement>(`details.${DETAILS_CLASS}`);
			if (!detailsDom) return;

			const renderer = (
				this.editor.editing.view as unknown as {
					_getRenderer?: () => { readonly domConverter: view.DomConverter } | null;
				}
			)._getRenderer?.();
			const detailsView = renderer?.domConverter.findCorrespondingViewNode(detailsDom);
			if (!(detailsView instanceof view.ViewElement)) return;
			const detailsModel = this.editor.editing.mapper.toModelElement(detailsView);
			if (!(detailsModel instanceof model.Element) || detailsModel.name !== DETAILS_MODEL) return;

			event.preventDefault();
			eventInfo.stop();
			this.editor.model.change(writer => {
				writer.setAttribute(
					DETAILS_COLLAPSED_ATTRIBUTE,
					detailsModel.getAttribute(DETAILS_COLLAPSED_ATTRIBUTE) !== true,
					detailsModel,
				);
			});
		});
	}
}

function allowRootBlocksInsideDetailsContent(schema: model.Schema): void {
	for (const definition of schema.getDefinitions()) {
		if (definition.name === DETAILS_CONTENT_MODEL || definition.name === DETAILS_SUMMARY_MODEL) continue;
		if (!definition.isBlock || !definition.allowIn.has('$root')) continue;
		schema.extend(definition.name, { allowIn: DETAILS_CONTENT_MODEL });
	}
}

function allowRootBlocksInsideDetailsSummary(schema: model.Schema): void {
	for (const definition of schema.getDefinitions()) {
		if (definition.name === DETAILS_CONTENT_MODEL || definition.name === DETAILS_SUMMARY_MODEL) continue;
		if (!definition.isBlock || !definition.allowIn.has('$root')) continue;
		schema.extend(definition.name, { allowIn: DETAILS_SUMMARY_MODEL });
	}
}

function collectDetails(root: model.Element | model.DocumentFragment): model.Element[] {
	const out: model.Element[] = [];
	const visit = (parent: model.Element | model.DocumentFragment) => {
		for (const child of parent.getChildren()) {
			if (!(child instanceof model.Element)) continue;
			if (child.name === DETAILS_MODEL) out.push(child);
			visit(child);
		}
	};
	visit(root);
	return out;
}
