// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import { normalizeLinkHref } from '@editor-clone/link';
import { findBlockImageImg, findLinkElementInFigure } from './imagelinkutils.js';

export function readImageLinkHrefFromFigure(figure: view.ViewElement): string | null {
	const link = findLinkElementInFigure(figure);
	if (!link) return null;
	return normalizeLinkHref(link.getAttribute('href'));
}

export function readImageLinkHrefFromBlockContent(figure: view.ViewElement): string | null {
	return readImageLinkHrefFromFigure(figure);
}

export function hasLinkedBlockImageContent(figure: view.ViewElement): boolean {
	return Boolean(findBlockImageImg(figure));
}
