// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DataDialogView, HtmlPanelView } from '../src/index.js';

describe('reverse row 29711 / tinymce#9623 dynamic select initial data', () => {
	it('initializes and updates every dynamically named select through dialog data', () => {
		const selectboxCount = 3;
		const names = Array.from({ length: selectboxCount }, (_, index) => `selectbox${index + 1}`);
		const initialData = Object.fromEntries(names.map(name => [name, '3'])) as Record<string, string>;
		const panel = new HtmlPanelView<Record<string, string>>({
			label: 'Dynamic settings',
			onInit({ api, element }) {
				for (const name of names) {
					const select = document.createElement('select');
					select.name = name;
					select.innerHTML =
						'<option value="1">Option 1</option>' +
						'<option value="2">Option 2</option>' +
						'<option value="3">Option 3</option>';
					select.value = api.getData()[name]!;
					select.addEventListener('change', () => api.setField(name, select.value));
					element.append(select);
				}
			},
			onData({ data, element }) {
				for (const name of names) {
					element.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!.value = data[name]!;
				}
			},
		});
		const dialog = new DataDialogView<Record<string, string>>({
			title: 'Settings',
			initialData,
			panels: [panel],
		});
		dialog.render();
		document.body.append(dialog.element!);
		dialog.open();

		const selects = [...dialog.element!.querySelectorAll<HTMLSelectElement>('select')];
		expect(selects).toHaveLength(3);
		expect(selects.map(select => select.value)).toEqual(['3', '3', '3']);
		expect(dialog.getData()).toEqual({
			selectbox1: '3',
			selectbox2: '3',
			selectbox3: '3',
		});

		dialog.setData(Object.fromEntries(names.map(name => [name, '2'])));
		expect(selects.map(select => select.value)).toEqual(['2', '2', '2']);
		expect(dialog.getData()).toEqual({
			selectbox1: '2',
			selectbox2: '2',
			selectbox3: '2',
		});

		dialog.destroy();
	});
});
