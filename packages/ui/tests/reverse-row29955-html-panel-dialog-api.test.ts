// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { DataDialogView, HtmlPanelView, type DialogDataApi } from '../src/index.js';

interface SettingsData {
	choice: string;
	nested: { enabled: boolean };
}

describe('reverse row 29955 / tinymce#10409 html panel dialog API', () => {
	it('provides custom panel lifecycle code with a stable getData/setData/submit/close API', () => {
		let apiFromInit: DialogDataApi<SettingsData> | undefined;
		const cleanup = vi.fn();
		const panel = new HtmlPanelView<SettingsData>({
			label: 'Custom settings',
			onInit({ api, element }) {
				apiFromInit = api;
				const select = document.createElement('select');
				select.innerHTML = '<option value="a">A</option><option value="b">B</option>';
				select.value = api.getData().choice;
				select.addEventListener('change', () => api.setData({ choice: select.value }));
				element.append(select);
				return cleanup;
			},
		});
		const dialog = new DataDialogView<SettingsData>({
			title: 'Settings',
			modal: true,
			initialData: { choice: 'a', nested: { enabled: false } },
			panels: [panel],
		});
		const changes: SettingsData[] = [];
		const submits: SettingsData[] = [];
		dialog.on('change:data', (_event, payload) => changes.push(payload as SettingsData));
		dialog.on('submit', (_event, payload) => submits.push(payload as SettingsData));
		dialog.render();
		document.body.append(dialog.element!);
		dialog.open();

		expect(apiFromInit).toBeDefined();
		const select = dialog.element!.querySelector('select')!;
		select.value = 'b';
		select.dispatchEvent(new Event('change', { bubbles: true }));
		expect(dialog.getData()).toEqual({ choice: 'b', nested: { enabled: false } });
		expect(changes.at(-1)).toEqual({ choice: 'b', nested: { enabled: false } });

		apiFromInit!.setData(data => ({
			...data,
			nested: { enabled: true },
		}));
		expect(apiFromInit!.getData()).toEqual({ choice: 'b', nested: { enabled: true } });
		apiFromInit!.submit();
		expect(submits).toEqual([{ choice: 'b', nested: { enabled: true } }]);
		apiFromInit!.close();
		expect(dialog.isOpen).toBe(false);

		dialog.destroy();
		expect(cleanup).toHaveBeenCalledTimes(1);
	});

	it('returns defensive snapshots so custom panels cannot mutate dialog state behind the API', () => {
		const dialog = new DataDialogView<SettingsData>({
			initialData: { choice: 'a', nested: { enabled: false } },
		});
		const snapshot = dialog.getData();

		snapshot.nested.enabled = true;

		expect(dialog.getData().nested.enabled).toBe(false);
		dialog.destroy();
	});
});
