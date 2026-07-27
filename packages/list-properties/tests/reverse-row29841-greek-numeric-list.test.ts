// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	GREEK_NUMERIC_COUNTER_STYLE_CSS,
	GREEK_NUMERIC_LIST_STYLE,
	installGreekNumericCounterStyle,
	formatGreekNumeral,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse exact repro row 29841: Greek numeric list markers', () => {
	it('uses Greek numerals rather than alphabetic Greek letters for markers 1 through 13', () => {
		expect(Array.from({ length: 13 }, (_, index) => formatGreekNumeral(index + 1))).toEqual([
			'α',
			'β',
			'γ',
			'δ',
			'ε',
			'στ',
			'ζ',
			'η',
			'θ',
			'ι',
			'ια',
			'ιβ',
			'ιγ',
		]);
		expect(formatGreekNumeral(20)).toBe('κ');
		expect(formatGreekNumeral(21)).toBe('κα');
		expect(formatGreekNumeral(0)).toBeNull();
		expect(formatGreekNumeral(10_000)).toBeNull();
	});

	it('offers, applies, and round-trips the Greek numeric marker style on numbered lists', async () => {
		const editor = await TestEditor.create();
		const items = Array.from({ length: 13 }, (_, index) => `<li>Item ${index + 1}</li>`).join('');
		editor.setData(`<ol>${items}</ol>`);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstItem, 0)));

		const dropdown = editor.ui.componentFactory.create('listStyle');
		dropdown.render();
		const options = [...dropdown.element!.querySelectorAll('option')].map(option => ({
			value: option.value,
			text: option.textContent,
		}));
		expect(options).toContainEqual({ value: GREEK_NUMERIC_LIST_STYLE, text: 'Greek numeric' });

		editor.execute('listStyle', { value: GREEK_NUMERIC_LIST_STYLE });

		expect(list.getAttribute('listStyle')).toBe(GREEK_NUMERIC_LIST_STYLE);
		expect(editor.getData()).toBe(
			`<ol style="list-style-image:none;list-style-type:${GREEK_NUMERIC_LIST_STYLE}">${items}</ol>`,
		);

		editor.setData(editor.getData());
		expect(
			(editor.model.getRoot('main')!.getChild(0) as model.Element).getAttribute('listStyle'),
		).toBe(GREEK_NUMERIC_LIST_STYLE);
		dropdown.destroy();
		await editor.destroy();
	});

	it('installs one reference-counted additive counter style per owner document', () => {
		expect(GREEK_NUMERIC_COUNTER_STYLE_CSS).toContain('@counter-style greek-numeric');
		expect(GREEK_NUMERIC_COUNTER_STYLE_CSS).toContain('10 "ι"');
		expect(GREEK_NUMERIC_COUNTER_STYLE_CSS).toContain('6 "στ"');

		const firstRelease = installGreekNumericCounterStyle(document);
		const secondRelease = installGreekNumericCounterStyle(document);
		const styles = document.head.querySelectorAll<HTMLStyleElement>(
			'style[data-editor-clone-counter-style="greek-numeric"]',
		);
		expect(styles).toHaveLength(1);
		expect(styles[0]!.textContent).toContain(GREEK_NUMERIC_COUNTER_STYLE_CSS);

		firstRelease();
		expect(document.head.querySelector('style[data-editor-clone-counter-style="greek-numeric"]')).not.toBeNull();
		secondRelease();
		expect(document.head.querySelector('style[data-editor-clone-counter-style="greek-numeric"]')).toBeNull();
		secondRelease();
	});
});
