// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import { View } from '../src/index.js';

class TestView extends View {
	protected override createElement(): HTMLElement {
		const el = document.createElement('div');
		el.className = 'test-view';
		return el;
	}
}

describe('View', () => {
	it('render is idempotent', () => {
		const view = new TestView();
		view.render();
		const first = view.element;
		view.render();
		expect(view.element).toBe(first);
	});

	it('throws when rendering after destroy', () => {
		const view = new TestView();
		view.render();
		view.destroy();
		expect(() => view.render()).toThrow(EditorCloneError);
	});

	it('destroy is idempotent', () => {
		const view = new TestView();
		view.render();
		view.destroy();
		expect(() => view.destroy()).not.toThrow();
		expect(view.isDestroyed).toBe(true);
	});

	it('row 13640 / reference-editor#15060: isVisible reports rendered DOM visibility', () => {
		const view = new TestView();
		const probe = view as unknown as { isVisible(): boolean };
		const wrapper = document.createElement('section');

		try {
			expect(probe.isVisible()).toBe(false);

			view.render();
			document.body.appendChild(wrapper);
			wrapper.append(view.element!);

			expect(probe.isVisible()).toBe(true);

			view.element!.style.display = 'none';
			expect(probe.isVisible()).toBe(false);

			view.element!.style.display = '';
			wrapper.hidden = true;
			expect(probe.isVisible()).toBe(false);

			wrapper.hidden = false;
			view.element!.setAttribute('aria-hidden', 'true');
			expect(probe.isVisible()).toBe(false);

			view.element!.removeAttribute('aria-hidden');
			expect(probe.isVisible()).toBe(true);

			view.destroy();
			expect(probe.isVisible()).toBe(false);
		} finally {
			view.destroy();
			wrapper.remove();
		}
	});
});
