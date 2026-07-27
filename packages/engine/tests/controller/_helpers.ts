// SPDX-License-Identifier: MIT

import { Document } from '../../src/model/index.js';
import Conversion from '../../src/conversion/conversion.js';

/**
 * Minimal schema + converters for controller integration tests.
 */
export function createControllerTestStack(): { model: Document; conversion: Conversion } {
	const model = new Document();
	model.createRoot();
	model.schema.register('paragraph', { inheritAllFrom: '$block' });

	const conversion = new Conversion();
	conversion.for('upcast').elementToElement({ view: 'p', model: 'paragraph' });
	conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
	conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

	return { model, conversion };
}

/**
 * Normalize HTML whitespace for round-trip assertions.
 *
 * @see https://html.spec.whatwg.org/multipage/infrastructure.html#strip-and-collapse-whitespace
 */
export function normalizeHtml(html: string): string {
	return html.replace(/\r\n/g, '\n').replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();
}
