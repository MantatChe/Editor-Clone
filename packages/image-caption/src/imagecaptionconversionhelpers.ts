// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { IMAGE_BLOCK } from '@editor-clone/image';

export function getBlockImageFromCaptionElement(caption: model.Element): model.Element | null {
	const parent = caption.parent;
	return parent instanceof model.Element && parent.name === IMAGE_BLOCK ? parent : null;
}
