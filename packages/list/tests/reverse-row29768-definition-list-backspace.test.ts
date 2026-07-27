// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HardBreak } from '../../hard-break/src/index.js';
import { Paragraph, Typing, TypingTestEditor } from '../../typing/tests/_helpers.js';
import { List } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const DEFINITION_LIST_MODEL = 'definitionList';
const DEFINITION_TERM_MODEL = 'definitionTerm';
const DEFINITION_DESCRIPTION_MODEL = 'definitionDescription';

describe('reverse row 29768 / tinymce#9767 definition-list Backspace', () => {
	it('registers and round-trips semantic DL, DT, and DD elements', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, HardBreak, List, Typing]);
		try {
			editor.setData('<dl><dt>Term</dt><dd>Definition<br><br></dd></dl>');

			const root = editor.model.getRoot('main')!;
			const list = root.getChild(0) as model.Element;
			expect(list.name).toBe(DEFINITION_LIST_MODEL);
			expect((list.getChild(0) as model.Element).name).toBe(DEFINITION_TERM_MODEL);
			expect((list.getChild(1) as model.Element).name).toBe(DEFINITION_DESCRIPTION_MODEL);
			expect(editor.getData()).toBe('<dl><dt>Term</dt><dd>Definition<br><br></dd></dl>');
		} finally {
			await editor.destroy();
		}
	});

	it('provides a public insertion command that creates a usable term and description pair', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, HardBreak, List, Typing]);
		try {
			expect(editor.commands.get('insertDefinitionList')).toBeTruthy();
			editor.execute('insertDefinitionList', { term: 'API', description: 'Application programming interface' });

			expect(editor.getData()).toBe(
				'<dl><dt>API</dt><dd>Application programming interface</dd></dl><p></p>',
			);
			expect(editor.model.selection.getFirstPosition()?.parent.name).toBe(DEFINITION_DESCRIPTION_MODEL);
		} finally {
			await editor.destroy();
		}
	});

	it('deletes consecutive blank lines inside DD while the Lists plugin is enabled', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<dl><dt>Term</dt><dd>Definition<br><br></dd></dl>' },
			[Paragraph, HardBreak, List, Typing],
		);
		try {
			const root = editor.model.getRoot('main')!;
			const list = root.getChild(0) as model.Element;
			const description = list.getChild(1) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(description, 'end'));
			});

			const first = new InputEvent('beforeinput', {
				inputType: 'deleteContentBackward',
				bubbles: true,
				cancelable: true,
			});
			editor.editing.view.fire('beforeinput', first);
			expect(first.defaultPrevented).toBe(true);
			expect(editor.getData()).toBe('<dl><dt>Term</dt><dd>Definition<br></dd></dl>');

			const second = new InputEvent('beforeinput', {
				inputType: 'deleteContentBackward',
				bubbles: true,
				cancelable: true,
			});
			editor.editing.view.fire('beforeinput', second);
			expect(second.defaultPrevented).toBe(true);
			expect(editor.getData()).toBe('<dl><dt>Term</dt><dd>Definition</dd></dl>');
		} finally {
			await editor.destroy();
		}
	});

	it('alternates DT and DD on Enter and exits from an empty definition item', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<dl><dt>Term</dt><dd>Definition</dd></dl>' },
			[Paragraph, HardBreak, List, Typing],
		);
		try {
			const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
			const term = list.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(term, 'end')));
			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			);
			expect(editor.getData()).toBe('<dl><dt>Term</dt><dd></dd><dd>Definition</dd></dl>');
			expect(editor.model.selection.getFirstPosition()?.parent.name).toBe(DEFINITION_DESCRIPTION_MODEL);

			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			);
			expect(editor.getData()).toBe('<dl><dt>Term</dt><dd>Definition</dd></dl><p></p>');
			expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');
		} finally {
			await editor.destroy();
		}
	});

	it('toggles selected blocks and exposes the definition-list toolbar component', async () => {
		const editor = await TestEditor.create({ initialData: '<p>API</p><p>Application programming interface</p>' });
		try {
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(root.getChild(0) as model.Element, 0),
						writer.createPositionAt(root.getChild(1) as model.Element, 'end'),
					),
				);
			});
			editor.execute('definitionList');
			expect(editor.getData()).toBe(
				'<dl><dt>API</dt><dd>Application programming interface</dd></dl>',
			);
			expect(editor.ui.componentFactory.has('definitionList')).toBe(true);

			editor.execute('definitionList');
			expect(editor.getData()).toBe('<p>API</p><p>Application programming interface</p>');
		} finally {
			await editor.destroy();
		}
	});
});
