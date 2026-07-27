// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { FormatChangedEvent } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BoldEditing, ParagraphEditing, TestEditor } from './_helpers.js';

const flushFormatObservers = async (): Promise<void> => {
	await new Promise<void>(resolve => queueMicrotask(resolve));
	await new Promise<void>(resolve => queueMicrotask(resolve));
};

describe('reverse exact repro row 29845: root-range formatChanged listener', () => {
	it('fires for a format applied after Ctrl+A creates a range whose containers are the editing root', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>Alpha</p><p>Beta</p>');
		const root = editor.model.getRoot('main')!;
		const notifications: Array<{ state: boolean; event: FormatChangedEvent }> = [];

		const unsubscribe = editor.formatter.formatChanged('bold', (state, event) => {
			notifications.push({ state, event });
		});

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});
		const selectedRange = editor.model.selection.getFirstRange()!;
		expect(selectedRange.start.parent).toBe(root);
		expect(selectedRange.end.parent).toBe(root);

		editor.execute('bold');
		await flushFormatObservers();

		expect(notifications).toHaveLength(1);
		expect(notifications[0]).toMatchObject({
			state: true,
			event: {
				name: 'bold',
				state: true,
				value: true,
				rangeStartsInRoot: true,
				rangeEndsInRoot: true,
			},
		});
		expect(editor.getData()).toBe('<p><strong>Alpha</strong></p><p><strong>Beta</strong></p>');

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});
		editor.execute('bold');
		await flushFormatObservers();

		expect(notifications.map(entry => entry.state)).toEqual([true, false]);
		expect(editor.getData()).toBe('<p>Alpha</p><p>Beta</p>');

		unsubscribe();
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});
		editor.execute('bold');
		await flushFormatObservers();
		expect(notifications.map(entry => entry.state)).toEqual([true, false]);

		await editor.destroy();
	});

	it('supports initial state, generic model attributes, multiple formats, and idempotent unsubscribe', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.model.schema.extend('$text', { allowAttributes: ['customFormat'] });
		editor.setData('<p>Alpha</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setAttribute('customFormat', 'accent', writer.createRangeOn(text));
			writer.setSelection(writer.createRangeOn(text));
		});

		const events: FormatChangedEvent[] = [];
		const unsubscribe = editor.subscribeToFormatChanges(
			['bold', 'customFormat'],
			event => events.push(event),
			{ emitInitial: true },
		);

		expect(events.map(event => [event.name, event.state, event.value, event.source])).toEqual([
			['bold', false, false, 'initial'],
			['customFormat', true, 'accent', 'initial'],
		]);

		editor.model.change(writer => {
			writer.removeAttribute('customFormat', writer.createRangeOn(text));
		});
		await flushFormatObservers();

		expect(events.at(-1)).toMatchObject({
			name: 'customFormat',
			state: false,
			value: undefined,
			source: 'data',
		});

		unsubscribe();
		unsubscribe();
		await editor.destroy();
	});
});
