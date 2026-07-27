// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import MentionSuggestionsView from './mentionsuggestionsview.js';
import { mentionLabel } from './mentionutils.js';
import type { MentionItem, NormalizedMention } from './types.js';

/**
 * Public object form accepted by mention feeds.
 *
 * The runtime normalizes this shape to {@link NormalizedMention} before
 * rendering/inserting it, but integrations often import the object-item type
 * directly when authoring custom feeds.
 */
export interface MentionFeedObjectItem extends MentionItem {}

/**
 * Small view that wraps a caller-owned DOM node for custom mention renderers.
 */
export class DomWrapperView extends View {
	constructor(private readonly _domElement: HTMLElement) {
		super();
	}

	protected override createElement(): HTMLElement {
		return this._domElement;
	}
}

/**
 * Public list item view for integrations that want to render or subclass a
 * single mention suggestion row without depending on private dropdown internals.
 */
export class MentionListItemView extends View {
	readonly item: NormalizedMention;

	constructor(item: NormalizedMention) {
		super();
		this.item = item;
	}

	protected override createElement(): HTMLElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-mention-suggestions__item';
		button.setAttribute('role', 'option');
		button.setAttribute('aria-label', mentionLabel(this.item));
		button.textContent = this.item.description
			? `${mentionLabel(this.item)} — ${this.item.description}`
			: mentionLabel(this.item);
		return button;
	}
}

/**
 * Backwards-compatible public name for the mention suggestions dropdown view.
 */
export class MentionsView extends MentionSuggestionsView {
	constructor(locale: Locale | undefined) {
		super(locale);
	}
}

/**
 * Compatibility alias used by some external mention UI extensions.
 */
export { MentionListItemView as MentionView };

