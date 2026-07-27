// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { computeLinkRuntimeAttributes, readLinkDecorators } from '../src/index.js';

describe('issue corpus row 8542 / reference-editor#7649', () => {
	it('does not invoke automatic decorator callbacks for an empty URL', () => {
		const callback = vi.fn(() => true);
		const decorators = readLinkDecorators({
			config: {
				get: (key: string) =>
					key === 'link.decorators'
						? { automatic: { internal: { mode: 'automatic', callback, attributes: { class: 'internal' } } } }
						: undefined,
			} as never,
		} as never);

		const runtime = computeLinkRuntimeAttributes('', decorators, []);
		expect(callback).not.toHaveBeenCalled();
		expect(runtime.view).toEqual({});
	});
});
