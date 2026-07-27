// SPDX-License-Identifier: MIT

import type { ClassicEditorConfig } from './classiceditor.js';

/** Full h1–h6 heading set for playground / pointer-QA (default heading plugin omits h1). */
export const DEVELOPER_HEADING_OPTIONS = Object.freeze([
	{ model: 'paragraph', view: 'p', title: 'Paragraph' },
	{ model: 'heading1', view: 'h1', title: 'Heading 1' },
	{ model: 'heading2', view: 'h2', title: 'Heading 2' },
	{ model: 'heading3', view: 'h3', title: 'Heading 3' },
	{ model: 'heading4', view: 'h4', title: 'Heading 4' },
	{ model: 'heading5', view: 'h5', title: 'Heading 5' },
	{ model: 'heading6', view: 'h6', title: 'Heading 6' },
]);

/** Shared editor config for developer playground and E2E slices. */
export const DEVELOPER_EDITOR_CONFIG: Pick<ClassicEditorConfig, 'heading'> = Object.freeze({
	heading: { options: [...DEVELOPER_HEADING_OPTIONS] },
});
