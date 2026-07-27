// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import {
	DIAGRAM_COMMAND,
	DIAGRAM_LANGUAGE_ATTRIBUTE,
	DIAGRAM_MODEL,
	DIAGRAM_SOURCE_ATTRIBUTE,
	Diagram,
	INSERT_DIAGRAM_COMMAND,
	normalizeDiagramLanguage,
	normalizeDiagramSource,
	renderDiagramPreview,
	sanitizeDiagramPreviewHtml,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Diagram', () => {
	it('normalizes source/language and sanitizes renderer HTML', () => {
		expect(normalizeDiagramLanguage(' Mermaid Flow ')).toBe('mermaid-flow');
		expect(normalizeDiagramLanguage('bad language !', 'graphviz')).toBe('graphviz');
		expect(normalizeDiagramSource('  graph TD;\r\nA-->B;  ')).toBe('graph TD;\nA-->B;');
		expect(normalizeDiagramSource('   ')).toBeNull();

		const preview = renderDiagramPreview(
			{ language: 'mermaid', source: 'graph TD;\nA-->B;' },
			() => '<svg onclick="alert(1)"><script>alert(1)</script><text>OK</text></svg>',
		);
		expect(preview.status).toBe('ok');
		expect(preview.html).toContain('<svg');
		expect(preview.html).toContain('<text>OK</text>');
		expect(preview.html).not.toContain('onclick');
		expect(preview.html).not.toContain('<script');
		expect(sanitizeDiagramPreviewHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>');
	});

	it('registers diagram schema and command', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered(DIAGRAM_MODEL)).toBe(true);
		expect(editor.model.schema.checkAttribute(DIAGRAM_MODEL, DIAGRAM_LANGUAGE_ATTRIBUTE)).toBe(true);
		expect(editor.model.schema.checkAttribute(DIAGRAM_MODEL, DIAGRAM_SOURCE_ATTRIBUTE)).toBe(true);
		expect(editor.commands.get(DIAGRAM_COMMAND)).toBeTruthy();
		expect(editor.commands.get(INSERT_DIAGRAM_COMMAND)).toBeTruthy();
		await editor.destroy();
	});

	it('round-trips diagram blocks through safe pre fallback HTML', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre data-diagram-language="mermaid">graph TD;\nA--&gt;B;</pre>');

		const diagram = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(diagram.name).toBe(DIAGRAM_MODEL);
		expect(diagram.getAttribute(DIAGRAM_LANGUAGE_ATTRIBUTE)).toBe('mermaid');
		expect(diagram.getAttribute(DIAGRAM_SOURCE_ATTRIBUTE)).toBe('graph TD;\nA-->B;');
		expect(editor.getData()).toBe('<pre data-diagram-language="mermaid">graph TD;\nA--&gt;B;</pre>');
		await editor.destroy();
	});

	it('keeps the legacy insertDiagram command alias wired to the same insertion semantics', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(INSERT_DIAGRAM_COMMAND, { language: 'mermaid', source: 'graph TD;\nA-->B;' });

		const diagram = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(diagram.name).toBe(DIAGRAM_MODEL);
		expect(diagram.getAttribute(DIAGRAM_LANGUAGE_ATTRIBUTE)).toBe('mermaid');
		expect(diagram.getAttribute(DIAGRAM_SOURCE_ATTRIBUTE)).toBe('graph TD;\nA-->B;');
		await editor.destroy();
	});

	it('inserts and updates diagrams through the public command', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(DIAGRAM_COMMAND, { language: 'mermaid', source: 'graph TD;\nA-->B;' });
		const diagram = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(diagram.name).toBe(DIAGRAM_MODEL);
		expect(diagram.getAttribute(DIAGRAM_LANGUAGE_ATTRIBUTE)).toBe('mermaid');
		expect(diagram.getAttribute(DIAGRAM_SOURCE_ATTRIBUTE)).toBe('graph TD;\nA-->B;');

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(diagram)));
		editor.execute(DIAGRAM_COMMAND, { language: 'graphviz', source: 'digraph { A -> B }' });
		expect(diagram.getAttribute(DIAGRAM_LANGUAGE_ATTRIBUTE)).toBe('graphviz');
		expect(diagram.getAttribute(DIAGRAM_SOURCE_ATTRIBUTE)).toBe('digraph { A -> B }');
		expect(editor.getData()).toBe('<p>Before</p><pre data-diagram-language="graphviz">digraph { A -&gt; B }</pre>');
		await editor.destroy();
	});

	it('uses an injectable renderer in the editing source/preview split', async () => {
		let renderCalls = 0;
		const editor = await TestEditor.create({
			diagram: {
				renderer: ({ language, source }: { language: string; source: string }) => {
					renderCalls++;
					return `<svg data-rendered-language="${language}"><text>${source}</text></svg>`;
				},
			},
		});
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(DIAGRAM_COMMAND, { language: 'mermaid', source: 'graph TD;\nA-->B;' });

		const root = editor.editing.view.getRoot('main')!;
		const wrapper = root.getChild(1) as view.ViewElement;
		expect(wrapper.getAttribute('data-editor-clone-diagram')).toBe('true');
		expect(wrapper.getAttribute('data-editor-clone-diagram-status')).toBe('ok');
		expect(renderCalls).toBeGreaterThan(0);

		const previewPane = wrapper.getChild(1) as view.ViewElement;
		const raw = previewPane.getChild(1) as view.RawElement & { _domValue: Element | null };
		expect(raw._domValue?.outerHTML).toContain('data-rendered-language="mermaid"');
		expect(raw._domValue?.outerHTML).toContain('graph TD;');
		expect(editor.getData()).not.toContain('data-rendered-language');
		await editor.destroy();
	});

	it('keeps renderer failures recoverable without losing source data', async () => {
		const editor = await TestEditor.create({
			diagram: {
				renderer: () => {
					throw new Error('bad graph');
				},
			},
		});
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(DIAGRAM_COMMAND, { language: 'mermaid', source: 'graph TD;\nA-->B;' });
		const wrapper = editor.editing.view.getRoot('main')!.getChild(1) as view.ViewElement;
		expect(wrapper.getAttribute('data-editor-clone-diagram-status')).toBe('error');
		expect(wrapper.getAttribute('data-editor-clone-diagram-error')).toContain('bad graph');
		expect(editor.getData()).toBe('<p>Before</p><pre data-diagram-language="mermaid">graph TD;\nA--&gt;B;</pre>');
		await editor.destroy();
	});

	it('registers a diagram source editor toolbar component', async () => {
		const editor = await TestEditor.create({}, [Diagram]);
		expect(editor.ui.componentFactory.has(DIAGRAM_COMMAND)).toBe(true);
		const dialog = editor.ui.componentFactory.create(DIAGRAM_COMMAND);
		dialog.render();
		expect(dialog.element?.querySelector('select[aria-label="Diagram language"]')).toBeTruthy();
		expect(dialog.element?.querySelector('textarea[aria-label="Diagram source"]')).toBeTruthy();
		await editor.destroy();
	});
});
