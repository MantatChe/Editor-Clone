// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import HeadingCommand from './headingcommand.js';
import {
	DEFAULT_HEADING_OPTIONS,
	headingModelToViewName,
	readHeadingOptions,
	type NormalizedHeadingViewDefinition,
} from './headingconfig.js';

/** Registers heading model elements, conversion, and the block-conversion command. */
export default class HeadingEditing extends Plugin {
	static override readonly pluginName = 'HeadingEditing';
	static override readonly requires = [ParagraphEditing];
	private _unregisterEmptyHeadingPostFixer: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({ heading: { options: DEFAULT_HEADING_OPTIONS } });
		const options = readHeadingOptions(editor);
		const headingOptions = options.filter(option => option.model !== 'paragraph');

		for (const option of headingOptions) {
			editor.model.schema.register(option.model, { inheritAllFrom: '$block' });

			for (const upcastView of headingUpcastViews(option)) {
				editor.conversion.upcast.onElement(
					upcastView.name,
					({ element, consumable, children }) => {
						if (!matchesHeadingOptionClass(element, upcastView.class)) return null;
						if (!consumable.consume(element, 'name')) return null;
						return {
							name: option.model,
							children: flattenInlineParagraphWrappers(children),
						};
					},
					option.converterPriority ?? priorities.high,
				);
			}

			editor.conversion.for('dataDowncast').elementToElement({
				model: option.model,
				view: (_modelElement, { writer }) =>
					writer.createContainerElement(option.view, option.class ? { class: option.class } : undefined),
				converterPriority: option.converterPriority,
			});
			editor.conversion.for('editingDowncast').elementToElement({
				model: option.model,
				view: (_modelElement, { writer }) =>
					writer.createContainerElement(headingModelToViewName(option.model, options) ?? option.view, {
						class: option.class ?? `editor-${option.model}`,
					}),
				converterPriority: option.converterPriority,
			});
		}

		editor.addCommand('heading', new HeadingCommand(options));
		const headingModels = new Set(headingOptions.map(option => option.model));
		this._unregisterEmptyHeadingPostFixer = editor.model.registerPostFixer(writer => {
			const root = editor.model.getRoot('main');
			if (!root) return false;

			for (const child of root.getChildren()) {
				if (
					child instanceof model.Element &&
					headingModels.has(child.name) &&
					child.maxOffset === 0 &&
					!placeholderOwnsEmptyHeading(editor, child.name)
				) {
					writer.rename(child, 'paragraph');
					return true;
				}
			}

			return false;
		});
	}

	override destroy(): void {
		this._unregisterEmptyHeadingPostFixer?.();
		this._unregisterEmptyHeadingPostFixer = null;
		super.destroy();
	}
}

function headingUpcastViews(option: {
	readonly view: string;
	readonly class?: string;
	readonly upcastAlso?: readonly NormalizedHeadingViewDefinition[];
}): readonly NormalizedHeadingViewDefinition[] {
	return [
		option.class ? { name: option.view, class: option.class } : { name: option.view },
		...(option.upcastAlso ?? []),
	];
}

function matchesHeadingOptionClass(
	element: { getAttribute(name: string): string | undefined },
	className: string | undefined,
): boolean {
	if (!className) return true;
	const expected = className.split(/\s+/).filter(Boolean);
	const actual = new Set((element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
	return expected.every(name => actual.has(name));
}

/**
 * Empty-heading normalization must yield to an installed placeholder feature
 * that explicitly owns that heading. Otherwise the post-fixer would erase the
 * configured model element before its placeholder can be projected.
 */
function placeholderOwnsEmptyHeading(editor: import('@editor-clone/core').Editor, modelName: string): boolean {
	if (!editor.plugins.has('PlaceholderEditing')) return false;
	const config = editor.config.get('placeholder') as
		| string
		| false
		| {
				readonly enabled?: boolean;
				readonly elements?: readonly string[];
				readonly elementText?: Readonly<Record<string, string>>;
		  }
		| undefined;
	if (config === false) return false;
	if (typeof config === 'string') return config.trim().length > 0;
	if (config?.enabled === false) return false;
	if (config?.elementText && Object.prototype.hasOwnProperty.call(config.elementText, modelName)) return true;
	if (config?.elements) return config.elements.includes(modelName);
	return /^heading[1-6]$/.test(modelName);
}
