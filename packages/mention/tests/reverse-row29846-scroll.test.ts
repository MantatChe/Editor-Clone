// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import MentionSuggestionsView from '../src/mentionsuggestionsview.js';

describe('row 29846 / tinymce#9984 mention suggestion visibility', () => {
	const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;

	afterEach(() => {
		HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
		document.body.replaceChildren();
	});

	it('scrolls the newly selected suggestion into view during arrow-key navigation', () => {
		const scrollIntoView = vi.fn();
		HTMLElement.prototype.scrollIntoView = scrollIntoView as typeof HTMLElement.prototype.scrollIntoView;

		const view = new MentionSuggestionsView(undefined);
		view.render();
		document.body.appendChild(view.element!);
		view.setItems(
			Array.from({ length: 25 }, (_, index) => ({
				id: String(index),
				name: `User ${index}`,
				marker: '@',
			})),
		);

		for (let index = 0; index < 18; index++) {
			view.moveSelection(1);
		}

		expect(view.element?.querySelector('[aria-selected="true"]')?.textContent).toContain('@User 18');
		expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });

		view.destroy();
	});
});
