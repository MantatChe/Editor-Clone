// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	collectReferencedFootnoteIds,
	findFootnoteSection,
	insertFootnoteItem,
	moveFootnoteSectionToEnd,
	readFootnoteId,
} from './footnoteutils.js';
import { FOOTNOTE_ITEM_MODEL, FOOTNOTE_SECTION_MODEL } from './constants.js';

/** Keeps the footnote section at the document end and removes orphaned entries. */
export function footnotePostFixer(writer: model.Writer, root: model.Element): boolean {
	let changed = false;
	const referenced = collectReferencedFootnoteIds(root);
	const section = findFootnoteSection(root);

	if (section) {
		for (const child of [...section.getChildren()]) {
			if (!(child instanceof model.Element) || child.name !== FOOTNOTE_ITEM_MODEL) continue;
			const id = readFootnoteId(child);
			if (!id || !referenced.has(id)) {
				writer.remove(child);
				changed = true;
			}
		}

		if (section.isEmpty && referenced.size === 0) {
			writer.remove(section);
			changed = true;
		} else {
			moveFootnoteSectionToEnd(writer, root, section);
		}
	}

	if (referenced.size > 0) {
		let activeSection = findFootnoteSection(root);
		if (!activeSection) {
			activeSection = writer.createElement(FOOTNOTE_SECTION_MODEL);
			writer.append(activeSection, root);
			changed = true;
		}
		moveFootnoteSectionToEnd(writer, root, activeSection);

		const existing = new Set<string>();
		for (const child of activeSection.getChildren()) {
			if (child instanceof model.Element && child.name === FOOTNOTE_ITEM_MODEL) {
				const id = readFootnoteId(child);
				if (id) existing.add(id);
			}
		}
		for (const id of referenced) {
			if (!existing.has(id)) {
				insertFootnoteItem(writer, activeSection, id);
				changed = true;
			}
		}
	}

	return changed;
}
