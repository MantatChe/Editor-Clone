// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	ADMONITION_CONTENT_MODEL,
	ADMONITION_ICON_ATTRIBUTE,
	ADMONITION_MODEL,
	ADMONITION_TITLE_MODEL,
	ADMONITION_TYPE_ATTRIBUTE,
	INSERT_ADMONITION_COMMAND,
	SET_ADMONITION_TYPE_COMMAND,
} from './constants.js';
import { registerAdmonitionConversion } from './admonitionconversion.js';
import type { AdmonitionConfig } from './admonitionconfig.js';
import { InsertAdmonitionCommand, SetAdmonitionTypeCommand, fixAdmonitionStructure } from './admonitioncommands.js';
import { installAdmonitionStyles } from './admonitionstyles.js';

/** Registers admonition schema, conversion, post-fixer, and commands. */
export default class AdmonitionEditing extends Plugin {
	static override readonly pluginName = 'AdmonitionEditing';
	static override readonly requires = [ParagraphEditing];

	private _unregisterPostFixer: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;
		editor.config.define({ admonition: { defaultType: 'note', definitions: [] } satisfies AdmonitionConfig });

		schema.register(ADMONITION_MODEL, {
			allowIn: ['$root', ADMONITION_CONTENT_MODEL, 'detailsContent'],
			allowChildren: [ADMONITION_TITLE_MODEL, ADMONITION_CONTENT_MODEL],
			allowAttributes: [ADMONITION_TYPE_ATTRIBUTE, ADMONITION_ICON_ATTRIBUTE],
			isBlock: true,
			isContent: true,
			isSelectable: true,
		});
		schema.register(ADMONITION_TITLE_MODEL, {
			allowIn: ADMONITION_MODEL,
			allowChildren: ['$text', '$inlineObject'],
			isLimit: true,
			isContent: true,
		});
		schema.register(ADMONITION_CONTENT_MODEL, {
			allowIn: ADMONITION_MODEL,
			allowChildren: ['paragraph', ADMONITION_MODEL],
			isLimit: true,
			isContent: true,
		});

		schema.setAttributeProperties(ADMONITION_TYPE_ATTRIBUTE, { isFormatting: false });
		schema.setAttributeProperties(ADMONITION_ICON_ATTRIBUTE, { isFormatting: false });
		registerAdmonitionConversion(editor);
		installAdmonitionStyles();
		editor.addCommand(INSERT_ADMONITION_COMMAND, new InsertAdmonitionCommand());
		editor.addCommand(SET_ADMONITION_TYPE_COMMAND, new SetAdmonitionTypeCommand());
		this._registerPostFixer();
	}

	override afterInit(): void {
		allowRootBlocksInsideAdmonitionContent(this.editor.model.schema);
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
			for (const admonition of collectAdmonitions(root)) {
				if (fixAdmonitionStructure(writer, admonition, this.editor)) return true;
			}
			return false;
		});
	}
}

function allowRootBlocksInsideAdmonitionContent(schema: model.Schema): void {
	for (const definition of schema.getDefinitions()) {
		if (definition.name === ADMONITION_CONTENT_MODEL || definition.name === ADMONITION_TITLE_MODEL) continue;
		if (!definition.isBlock || !definition.allowIn.has('$root')) continue;
		schema.extend(definition.name, { allowIn: ADMONITION_CONTENT_MODEL });
	}
}

function collectAdmonitions(root: model.Element | model.DocumentFragment): model.Element[] {
	const out: model.Element[] = [];
	const visit = (parent: model.Element | model.DocumentFragment) => {
		for (const child of parent.getChildren()) {
			if (!(child instanceof model.Element)) continue;
			if (child.name === ADMONITION_MODEL) out.push(child);
			visit(child);
		}
	};
	visit(root);
	return out;
}
