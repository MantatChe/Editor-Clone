// SPDX-License-Identifier: MIT

import { DEVELOPER_TOOLBAR_ITEMS, type ClassicToolbarItemName } from '@editor-clone/classic-editor/defaulttoolbar';

function withPlaygroundToolbarItems(items: readonly ClassicToolbarItemName[]): ClassicToolbarItemName[] {
	const result: ClassicToolbarItemName[] = [];

	for (const item of items) {
		result.push(item);

		if (item === 'fontFamily') {
			result.push('textPartLanguage', 'wordCount', 'documentTitle', 'emailHelper');
		}

		if (item === 'insertImage') {
			result.push('insertMediaEmbed', 'insertAudioEmbed', 'mediaEmbedStyle');
		}

		if (item === 'specialCharacters') {
			result.push('htmlEmbed', 'sourceEditing');
		}
	}

	return result;
}

/** Full playground toolbar: developer controls plus P8/P11/P12 items composed in this app only. */
export const PLAYGROUND_TOOLBAR_ITEMS: ReadonlyArray<ClassicToolbarItemName> =
	withPlaygroundToolbarItems(DEVELOPER_TOOLBAR_ITEMS);
