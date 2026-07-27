// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import {
	DEFAULT_SPECIAL_CHARACTER_SETS,
	SPECIAL_CHARACTERS_COMMAND,
	SpecialCharacters,
	SpecialCharactersEditing,
	readSpecialCharacterSets,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('readSpecialCharacterSets', () => {
	it('returns predefined categories by default', () => {
		const sets = readSpecialCharacterSets(undefined);
		expect(sets.map(set => set.id)).toEqual(['all', ...DEFAULT_SPECIAL_CHARACTER_SETS.map(set => set.id)]);
	});

	it('row 7578 / reference-editor#6157: All category is first and contains the merged character inventory', () => {
		const sets = readSpecialCharacterSets(undefined);
		const all = sets[0]!;
		const merged = [...new Set(DEFAULT_SPECIAL_CHARACTER_SETS.flatMap(set => set.characters))];

		expect(all.id).toBe('all');
		expect(all.title).toBe('All');
		expect(all.characters).toEqual(merged);
	});

	it('row 7420 / reference-editor#5987: default text characters include per-mille and per-ten-thousand signs', () => {
		const textSet = readSpecialCharacterSets(undefined).find(set => set.id === 'text');

		expect(textSet?.characters).toContain('‰');
		expect(textSet?.characters).toContain('‱');
	});

	it('row 11600 / reference-editor#11941: default character inventory has no undefined Regional_Indicator entries', () => {
		const sets = readSpecialCharacterSets(undefined);

		expect(sets.flatMap(set => set.characters)).not.toContain(undefined);
		expect(sets.flatMap(set => set.characters)).not.toContain('undefined');
		expect(sets.some(set => set.id === 'Regional_Indicator')).toBe(false);
	});
});

describe('SpecialCharacters', () => {
	it('inserts a selected character at the caret', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharactersEditing]);
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 5));
		});

		editor.execute(SPECIAL_CHARACTERS_COMMAND, { character: '€' });
		expect(editor.getData()).toBe('<p>Hello€</p>');
		await editor.destroy();
	});

	it('row 12250 / reference-editor#12857: typing after an inserted emoji appends the typed character once', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharactersEditing]);
		const longPrefix = 'a'.repeat(160);
		editor.setData(`<p>${longPrefix}</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 80));
		});

		editor.execute(SPECIAL_CHARACTERS_COMMAND, { character: '🙂' });
		editor.editing.view.fire(
			'beforeinput',
			new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true }),
		);

		expect(editor.getData()).toBe(`<p>${'a'.repeat(80)}🙂x${'a'.repeat(80)}</p>`);
		await editor.destroy();
	});

	it('registers a categorized dialog component', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharacters]);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND);
		dialog.render();
		expect(dialog.element?.querySelector('select[aria-label="Special character category"]')).toBeTruthy();
		expect(dialog.element?.querySelectorAll('.ck-special-characters-dialog__grid button').length).toBeGreaterThan(
			0,
		);
		await editor.destroy();
	});

	it('row 13387 / reference-editor#14673: special characters panel itself has no unnecessary tabindex outline target', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharacters]);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			readonly element?: HTMLElement | null;
		};
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.open();

		const panel = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__panel')!;
		expect(panel.hasAttribute('tabindex')).toBe(false);
		expect(panel.querySelector('select[aria-label="Special character category"]')).toBeTruthy();

		dialog.destroy();
		await editor.destroy();
	});

	it('row 11908 / reference-editor#12393: keyboard focus updates the special character preview label', async () => {
		const editor = await TestEditor.create(
			{
				specialCharacters: {
					sets: [{ id: 'currency', title: 'Currency', characters: ['€', '£'] }],
				},
			},
			[Paragraph, Typing, SpecialCharacters],
		);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			readonly element?: HTMLElement | null;
		};
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.open();
		const label = dialog.element!.querySelector<HTMLElement>(
			'.ck-special-characters-dialog__character-label',
		)!;
		const tiles = [
			...dialog.element!.querySelectorAll<HTMLButtonElement>('.ck-special-characters-dialog__grid button'),
		];

		tiles[0]!.focus();
		expect(label.textContent).toContain('€');

		tiles[1]!.focus();
		expect(label.textContent).toContain('£');

		dialog.destroy();
		await editor.destroy();
	});

	it('row 11954 / reference-editor#12464: renders the special characters form header as heading markup', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharacters]);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			readonly element?: HTMLElement | null;
		};
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.open();

		const heading = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__heading');
		expect(heading?.tagName).toBe('H2');
		expect(heading?.textContent).toBe('Special characters');

		dialog.destroy();
		await editor.destroy();
	});

	it('supports custom character sets from config', async () => {
		const editor = await TestEditor.create(
			{
				specialCharacters: {
					sets: [{ id: 'custom', title: 'Custom', characters: ['Ω'] }],
				},
			},
			[Paragraph, Typing, SpecialCharacters],
		);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND);
		dialog.render();
		const option = dialog.element?.querySelector('select option');
		expect(option?.textContent).toBe('All');
		expect(dialog.element?.querySelectorAll('select option')[1]?.textContent).toBe('Custom');
		await editor.destroy();
	});

	it('row 11046 / reference-editor#11186: can replace the toolbar icon with a custom text label', async () => {
		const editor = await TestEditor.create(
			{
				specialCharacters: {
					buttonLabel: 'Emoji',
					showIcon: false,
				},
			},
			[Paragraph, Typing, SpecialCharacters],
		);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND);
		dialog.render();
		const button = dialog.element?.querySelector('button[aria-label="Emoji"]');

		expect(button).not.toBeNull();
		expect(button?.querySelector('.ck-button__icon')).toBeNull();
		expect(button?.querySelector('.ck-button__label')?.getAttribute('aria-hidden')).not.toBe('true');
		expect(button?.textContent).toContain('Emoji');
		await editor.destroy();
	});


	it('row 11722 / reference-editor#12121: inserting a special character restores focus to the chosen tile', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharacters]);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			on(event: 'insert', callback: () => void): void;
			readonly element?: HTMLElement | null;
		};
		const outside = document.createElement('button');
		outside.type = 'button';
		document.body.appendChild(outside);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.open();
		dialog.on('insert', () => outside.focus());

		const firstTile = dialog.element!.querySelector<HTMLButtonElement>(
			'.ck-special-characters-dialog__grid button',
		)!;
		firstTile.focus();
		firstTile.click();
		await Promise.resolve();

		expect(document.activeElement).toBe(firstTile);
		dialog.destroy();
		outside.remove();
		await editor.destroy();
	});

	it('row 7638 / reference-editor#6220: open special characters dropdown overlays table balloons', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharacters]);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			readonly element?: HTMLElement | null;
		};
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.open();

		const panel = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__panel')!;
		expect(Number(panel.style.zIndex)).toBeGreaterThan(80);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 9280 / reference-editor#8669: special characters panel constrains its grid on narrow screens', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharacters]);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			readonly element?: HTMLElement | null;
		};
		dialog.render();
		dialog.open();

		const panel = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__panel')!;
		const grid = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__grid')!;
		expect(panel.style.maxWidth).toContain('100vw');
		expect(panel.style.overflowY).toBe('auto');
		expect(grid.style.gridTemplateColumns).toContain('auto-fit');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 14428 / reference-editor#16325: special characters panel is fixed-positioned instead of stretching a narrow host', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, SpecialCharacters]);
		const host = document.createElement('div');
		host.style.width = '120px';
		host.style.overflow = 'visible';
		document.body.appendChild(host);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			readonly element?: HTMLElement | null;
		};
		dialog.render();
		host.appendChild(dialog.element!);
		const button = dialog.element!.querySelector<HTMLButtonElement>('button')!;
		button.getBoundingClientRect = () =>
			({
				left: 280,
				right: 312,
				top: 10,
				bottom: 42,
				width: 32,
				height: 32,
				x: 280,
				y: 10,
				toJSON: () => ({}),
			}) as DOMRect;

		dialog.open();

		const panel = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__panel')!;
		expect(panel.style.position).toBe('fixed');
		expect(Number.parseFloat(panel.style.left)).toBeLessThanOrEqual(280);
		expect(Number.parseFloat(panel.style.top)).toBeGreaterThan(42);

		dialog.destroy();
		host.remove();
		await editor.destroy();
	});
});
