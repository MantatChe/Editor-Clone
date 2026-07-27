// SPDX-License-Identifier: MIT

import ClassicEditor, {
	type ClassicEditorConfig,
	type ClassicEditorCreateSource,
} from './classiceditor.js';

/**
 * Convenience editor class that always enables page-style inline editing.
 *
 * The editor uses the host page's content styles and never synthesizes default
 * content/skin stylesheet URLs. Explicit `theme` stylesheet descriptors remain
 * available to integrations that intentionally request them.
 */
export default class InlineEditor extends ClassicEditor {
	static override async create(
		sourceElementOrData: ClassicEditorCreateSource = {},
		config: ClassicEditorConfig = {},
	): Promise<InlineEditor> {
		const sourceInline = isInlineEditorConfig(sourceElementOrData)
			? sourceElementOrData.inline
			: undefined;
		const editor = await super.create(sourceElementOrData, {
			...config,
			inline: config.inline ?? sourceInline ?? true,
		});
		return editor as InlineEditor;
	}
}

function isInlineEditorConfig(source: ClassicEditorCreateSource): source is ClassicEditorConfig {
	if (!source || typeof source !== 'object') return false;
	return typeof Element === 'undefined' || !(source instanceof Element);
}
