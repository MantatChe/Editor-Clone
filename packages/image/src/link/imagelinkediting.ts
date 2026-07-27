// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { LinkEditing, LINK_HREF, type LinkDecoratorSet } from '@editor-clone/link';
import { IMAGE_BLOCK, IMAGE_INLINE, IMAGE_LINK_ATTRIBUTES } from '../constants.js';
import ImageEditing from '../imageediting.js';
import LinkImageCommand from './imagelinkcommand.js';
import { registerImageLinkDowncast, registerImageLinkUpcast } from './imagelinkconversion.js';

/** Registers image linkHref schema, conversion, and the block-image linkImage command. */
export default class ImageLinkEditing extends Plugin {
	static override readonly pluginName = 'ImageLinkEditing';
	static override readonly requires = [ImageEditing, LinkEditing];

	override init(): void {
		const editor = this.editor;
		const decorators = (editor.plugins.get('LinkEditing') as LinkEditing).decorators;
		const imageDecorators = readImageLinkDecorators(editor, decorators);
		if (editor.model.schema.isRegistered(IMAGE_BLOCK)) {
			editor.model.schema.extend(IMAGE_BLOCK, { allowAttributes: LINK_HREF });
			if (shouldPreserveGhsLinkAttributes(editor)) {
				editor.model.schema.extend(IMAGE_BLOCK, { allowAttributes: IMAGE_LINK_ATTRIBUTES });
			}
			for (const decorator of decorators.manual) {
				editor.model.schema.extend(IMAGE_BLOCK, { allowAttributes: decorator.modelAttribute });
			}
		}
		if (editor.model.schema.isRegistered(IMAGE_INLINE)) {
			editor.model.schema.extend(IMAGE_INLINE, { allowAttributes: LINK_HREF });
			if (shouldPreserveGhsLinkAttributes(editor)) {
				editor.model.schema.extend(IMAGE_INLINE, { allowAttributes: IMAGE_LINK_ATTRIBUTES });
			}
			for (const decorator of decorators.manual) {
				editor.model.schema.extend(IMAGE_INLINE, { allowAttributes: decorator.modelAttribute });
			}
		}

		registerImageLinkUpcast(editor, imageDecorators);
		registerImageLinkDowncast(editor.conversion.dataDowncast, editor.conversion.editingDowncast, imageDecorators);
		editor.addCommand('linkImage', new LinkImageCommand());
	}
}

function readImageLinkDecorators(
	editor: import('@editor-clone/core').Editor,
	decorators: LinkDecoratorSet,
): LinkDecoratorSet {
	const hasExplicitDecorators =
		!!editor.config.get('link.decorators') && typeof editor.config.get('link.decorators') === 'object';
	const hasExplicitExternalTarget = editor.config.get('link.addTargetToExternalLinks') === true;
	if (hasExplicitDecorators || hasExplicitExternalTarget) return decorators;
	return { automatic: [], manual: decorators.manual };
}

function shouldPreserveGhsLinkAttributes(editor: import('@editor-clone/core').Editor): boolean {
	const config = editor.config.get('generalHtmlSupport');
	if (!config || typeof config !== 'object') return false;
	const allow = (config as { readonly allow?: unknown }).allow;
	if (!Array.isArray(allow)) return false;
	return allow.some(rule => {
		if (!rule || typeof rule !== 'object') return false;
		const record = rule as {
			readonly name?: unknown;
			readonly attributes?: unknown;
			readonly classes?: unknown;
			readonly styles?: unknown;
		};
		if (!linkRuleNameMatches(record.name)) return false;
		return Boolean(record.attributes || record.classes || record.styles);
	});
}

function linkRuleNameMatches(name: unknown): boolean {
	if (typeof name === 'string') return name.toLowerCase() === 'a';
	if (name instanceof RegExp) {
		name.lastIndex = 0;
		return name.test('a');
	}
	return false;
}
