// SPDX-License-Identifier: MIT

export type KeyboardMatrixSurface =
	| 'editor-toolbar'
	| 'floating-toolbar'
	| 'block-toolbar'
	| 'contextual-toolbar'
	| 'command-palette'
	| 'dialogs-and-forms'
	| 'editable-content';

export interface KeyboardMatrixEntry {
	readonly phase: string;
	readonly slice: string;
	readonly surface: KeyboardMatrixSurface;
	readonly scope: string;
	readonly shortcut: string;
	readonly action: string;
	readonly expectedFocus: string;
	readonly exit: string;
	readonly notes: string;
}

export const P20_KEYBOARD_MATRIX = [
	{
		phase: 'P0-P20',
		slice: 'S06',
		surface: 'editor-toolbar',
		scope: 'Static editor toolbar and wrapped toolbar rows',
		shortcut: 'Tab, ArrowLeft/ArrowRight, ArrowUp/ArrowDown, Home, End, Enter, Space',
		action: 'Enter the toolbar once, then move between every button and native select through roving tabindex.',
		expectedFocus:
			'Exactly one visible toolbar control has tabindex=0; arrow keys move focus without leaving the toolbar.',
		exit: 'Tab continues to the next page focus target; Escape is ignored by the static toolbar.',
		notes: 'Covers P0-P19 toolbar buttons and native dropdown controls contributed through ComponentFactory.',
	},
	{
		phase: 'P20',
		slice: 'S01',
		surface: 'floating-toolbar',
		scope: 'Selection-anchored inline toolbar',
		shortcut: 'Alt+F10, ArrowLeft/ArrowRight, Home, End, Enter, Space, Escape',
		action: 'Open/focus the floating toolbar for the current text selection and execute inline formatting controls.',
		expectedFocus: 'Focus lands on the first visible floating-toolbar control and roves inside that toolbar only.',
		exit: 'Escape closes the floating toolbar and returns focus to the editable unless IME composition is active.',
		notes: 'Toolbar must never focus itself automatically while a user is composing text.',
	},
	{
		phase: 'P20',
		slice: 'S02',
		surface: 'block-toolbar',
		scope: 'Current-block left rail',
		shortcut: 'Alt+F9, ArrowLeft/ArrowRight, Home, End, Enter, Space, Escape',
		action: 'Focus block type, select, duplicate, delete, move, and copy-link controls without using a pointer.',
		expectedFocus:
			'Focus starts on block type and roves across every rail action with exactly one tabindex=0 control.',
		exit: 'Escape closes the rail and returns focus to the editable.',
		notes: 'The rail uses native buttons/selects and preserves the current model selection before action execution.',
	},
	{
		phase: 'P20',
		slice: 'S03',
		surface: 'contextual-toolbar',
		scope: 'Selected table/image/media/details/math widget toolbar',
		shortcut: 'Alt+F8, ArrowLeft/ArrowRight, Home, End, Enter, Space, Escape',
		action: 'Focus local widget actions and execute command-backed controls without pointer interaction.',
		expectedFocus:
			'Focus lands on the first local widget control and returns to the selected widget or editable after exit.',
		exit: 'Escape closes the contextual toolbar and returns focus to the selected widget/caret.',
		notes: 'Native dropdown controls participate in the same toolbar roving tabindex as buttons.',
	},
	{
		phase: 'P20',
		slice: 'S04',
		surface: 'command-palette',
		scope: 'Searchable command palette dialog',
		shortcut: 'Ctrl+K / Cmd+K, text input, ArrowUp/ArrowDown, Enter, Escape',
		action: 'Search, move active result, execute the active command, and close without using the pointer.',
		expectedFocus: 'Focus lands in the combobox; aria-activedescendant mirrors the active option.',
		exit: 'Escape or successful execution closes the palette and returns focus to the editable.',
		notes: 'Disabled results remain visible with aria-disabled and are not executable.',
	},
	{
		phase: 'P0-P20',
		slice: 'S06',
		surface: 'dialogs-and-forms',
		scope: 'Feature dialogs and compact native form controls',
		shortcut: 'Tab, Shift+Tab, Enter, Space, Escape',
		action:
			'Reach labelled form controls; Tab or Shift+Tab navigates to the next focusable field or an element outside the editor; submit/apply, cancel, and restore focus deterministically.',
		expectedFocus: 'Every visible form control has an accessible name and browser-native focus semantics.',
		exit: 'Dialog-specific cancel/apply action returns focus to the originating toolbar/widget/editable target.',
		notes: 'The P20 audit intentionally checks labels directly instead of using axe-core.',
	},
	{
		phase: 'P0-P20',
		slice: 'S06',
		surface: 'editable-content',
		scope: 'Editable content root',
		shortcut: 'Text input, selection shortcuts, IME composition, feature keystrokes',
		action: 'Keep content focus stable while contextual UI opens/closes around the editable.',
		expectedFocus:
			'Contextual UI never steals focus on open; explicit shortcuts move focus and Escape restores it.',
		exit: 'Focus remains in or returns to the editable unless the user intentionally moves elsewhere.',
		notes: 'Content lang/dir remains independent from UI lang/dir from P20-S05.',
	},
] as const satisfies readonly KeyboardMatrixEntry[];

export function keyboardMatrixForSurface(surface: KeyboardMatrixSurface): KeyboardMatrixEntry[] {
	return P20_KEYBOARD_MATRIX.filter(entry => entry.surface === surface);
}

export function formatKeyboardMatrixMarkdown(entries: readonly KeyboardMatrixEntry[] = P20_KEYBOARD_MATRIX): string {
	const lines = [
		'| Phase | Slice | Surface | Shortcut | Expected focus | Exit |',
		'| --- | --- | --- | --- | --- | --- |',
	];
	for (const entry of entries) {
		lines.push(
			`| ${entry.phase} | ${entry.slice} | ${entry.surface} | ${entry.shortcut} | ${entry.expectedFocus} | ${entry.exit} |`,
		);
	}
	return lines.join('\n');
}
