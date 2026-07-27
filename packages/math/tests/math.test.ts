// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { MarkdownGfm } from '@editor-clone/markdown-gfm';
import { Paragraph, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import {
	MATH_BLOCK_MODEL,
	MATH_COMMAND,
	MATH_INLINE_MODEL,
	MATH_SOURCE_ATTRIBUTE,
	Math,
	normalizeMathSource,
	renderMathPreview,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

class TestHeadings extends Plugin {
	static override readonly pluginName = 'TestHeadings';
	static override readonly requires = [Paragraph];

	override init(): void {
		this.editor.model.schema.register('heading2', { inheritAllFrom: '$block' });
		this.editor.conversion.upcast.onElement('h2', ({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			return { name: 'heading2', children: flattenInlineParagraphWrappers(children) };
		});
		this.editor.conversion.for('dataDowncast').elementToElement({
			model: 'heading2',
			view: (_el, { writer }) => writer.createContainerElement('h2'),
		});
		this.editor.conversion.for('editingDowncast').elementToElement({
			model: 'heading2',
			view: (_el, { writer }) => writer.createContainerElement('h2'),
		});
	}
}

function containsModelElement(item: model.Node, name: string): boolean {
	if (item instanceof model.Element) {
		if (item.name === name) return true;
		for (const child of item.getChildren()) {
			if (containsModelElement(child, name)) return true;
		}
	}
	return false;
}

describe('Math', () => {
	it('normalizes TeX source and reports recoverable invalid input', () => {
		expect(normalizeMathSource('  x^2 + y^2  ')).toBe('x^2 + y^2');
		expect(normalizeMathSource('   ')).toBeNull();
		const invalid = renderMathPreview('\\frac{1', { displayMode: false });
		expect(invalid.status).toBe('error');
		expect(invalid.error).toMatch(/invalid/i);
	});

	it('registers inline and block formula schema plus command', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered(MATH_INLINE_MODEL)).toBe(true);
		expect(editor.model.schema.isRegistered(MATH_BLOCK_MODEL)).toBe(true);
		expect(editor.model.schema.checkAttribute(MATH_INLINE_MODEL, MATH_SOURCE_ATTRIBUTE)).toBe(true);
		expect(editor.model.schema.checkAttribute(MATH_BLOCK_MODEL, MATH_SOURCE_ATTRIBUTE)).toBe(true);
		expect(editor.commands.get(MATH_COMMAND)).toBeTruthy();
		await editor.destroy();
	});

	it('round-trips inline and block formulas through semantic HTML', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<p>Area <span data-editor-clone-math="inline" data-editor-clone-math-source="\\pi r^2">πr²</span></p>' +
				'<div data-editor-clone-math="block" data-editor-clone-math-source="\\int_0^1 x dx">∫_0^1 x dx</div>',
		);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = paragraph.getChild(1) as model.Element;
		const block = editor.model.getRoot('main')!.getChild(1) as model.Element;

		expect(inline.name).toBe(MATH_INLINE_MODEL);
		expect(inline.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('\\pi r^2');
		expect(block.name).toBe(MATH_BLOCK_MODEL);
		expect(block.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('\\int_0^1 x dx');
		expect(editor.getData()).toContain('data-editor-clone-math="inline"');
		expect(editor.getData()).toContain('data-editor-clone-math-source="\\pi r^2"');
		expect(editor.getData()).toContain('data-editor-clone-math="block"');
		await editor.destroy();
	});

	it('row 12682 / reference-editor#13537: inline math widgets use inline-block focus geometry in editing view', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Area <span data-editor-clone-math="inline" data-editor-clone-math-source="x^2">x²</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const formula = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === MATH_INLINE_MODEL,
		) as model.Element;
		const wrapper = editor.editing.mapper.toViewElement(formula);

		expect(wrapper?.getAttribute('style')).toContain('display:inline-block');
		await editor.destroy();
	});

	it('does not upcast ordinary span wrappers as inline formulas', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, Math]);
		editor.setData('<h2><span class="mw-headline" id="References">References</span></h2>');

		const root = editor.model.getRoot('main')!;
		const heading = root.getChild(0) as model.Element;

		expect(heading.name).toBe('heading2');
		expect(containsModelElement(root, MATH_INLINE_MODEL)).toBe(false);
		expect(editor.getData()).toBe('<h2>References</h2>');
		expect(editor.getData()).not.toContain('data-editor-clone-math');
		await editor.destroy();
	});

	it('does not upcast ordinary div paste containers as block formulas', async () => {
		const editor = await TestEditor.create();
		editor.setData('<div><br><br><div>CCC</div><div>DDD</div><br><br></div>');

		const root = editor.model.getRoot('main')!;

		expect(containsModelElement(root, MATH_BLOCK_MODEL)).toBe(false);
		expect(editor.getData()).not.toContain('data-editor-clone-math');
		expect(editor.getData()).not.toContain('data-editor-clone-math-source="CCCDDD"');
		await editor.destroy();
	});

	it('inserts and updates formulas through the public math command', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Energy </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(MATH_COMMAND, { source: 'E=mc^2', display: 'inline' });
		const inline = paragraph.getChild(1) as model.Element;
		expect(inline.name).toBe(MATH_INLINE_MODEL);
		expect(inline.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('E=mc^2');

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		editor.execute(MATH_COMMAND, { source: 'E=mc^3', display: 'inline' });
		expect(inline.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('E=mc^3');

		editor.execute(MATH_COMMAND, { source: '\\sum_{i=1}^n i', display: 'block' });
		const block = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(block.name).toBe(MATH_BLOCK_MODEL);
		expect(block.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('\\sum_{i=1}^n i');

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		editor.execute(MATH_COMMAND, { source: '\\alpha + \\beta', display: 'block' });
		const convertedBlock = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(convertedBlock.name).toBe(MATH_BLOCK_MODEL);
		expect(convertedBlock.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('\\alpha + \\beta');

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(convertedBlock)));
		editor.execute(MATH_COMMAND, { source: 'a^2+b^2=c^2', display: 'inline' });
		const convertedParagraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		const convertedInline = convertedParagraph.getChild(0) as model.Element;
		expect(convertedInline.name).toBe(MATH_INLINE_MODEL);
		expect(convertedInline.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('a^2+b^2=c^2');
		await editor.destroy();
	});

	it('round-trips formula delimiters through Markdown GFM I/O when both plugins are loaded', async () => {
		const editor = await TestEditor.create({ markdownIo: { enabled: true } }, [Math, MarkdownGfm]);
		editor.setData('Area $\\pi r^2$\n\n$$\n\\int_0^1 x dx\n$$');
		expect(editor.getData()).toBe('Area $\\pi r^2$\n\n$$\n\\int_0^1 x dx\n$$');
		await editor.destroy();
	});

	it('row 10719 / reference-editor#10738: display formulas survive HTML and Markdown round-trips', async () => {
		const editor = await TestEditor.create({ markdownIo: { enabled: true } }, [Math, MarkdownGfm]);
		editor.setData('$$\n\\frac{a}{b}\n$$');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(block.name).toBe(MATH_BLOCK_MODEL);
		expect(block.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('\\frac{a}{b}');
		expect(editor.getData()).toBe('$$\n\\frac{a}{b}\n$$');

		editor.setData('<div data-editor-clone-math="block" data-editor-clone-math-source="x^2">preview</div>');
		expect(editor.getData()).toBe('$$\nx^2\n$$');
		await editor.destroy();
	});

	it('row 11729 / reference-editor#12129: accepts MathML carrying a LaTeX annotation', async () => {
		const editor = await TestEditor.create();

		expect(() =>
			editor.setData(
				'<p>Formula <math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><annotation encoding="LaTeX">a+b</annotation></semantics></math></p>',
			),
		).not.toThrow();

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const formula = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === MATH_INLINE_MODEL,
		) as model.Element | undefined;
		expect(formula).toBeTruthy();
		expect(formula!.getAttribute(MATH_SOURCE_ATTRIBUTE)).toBe('a+b');
		expect(editor.getData()).toContain('data-editor-clone-math-source="a+b"');
		await editor.destroy();
	});

	it('registers a TeX source editor toolbar component', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has(MATH_COMMAND)).toBe(true);
		const dialog = editor.ui.componentFactory.create(MATH_COMMAND);
		dialog.render();
		expect(dialog.element?.querySelector('textarea[aria-label="TeX source"]')).toBeTruthy();
		expect(dialog.element?.querySelector('select[aria-label="Formula display mode"]')).toBeTruthy();
		await editor.destroy();
	});
});
