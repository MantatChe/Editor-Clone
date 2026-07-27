// SPDX-License-Identifier: MIT

import { describe, expect, it, afterEach } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { model } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('P0-S12 regression — ClassicEditor integration', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('typing and undo on mounted ClassicEditor', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p></p>' });

		const editable = editor.ui.view.editableView.element!;
		dispatchInputEvent(editable, 'beforeinput', { inputType: 'insertText', data: 'hi' });
		expect(editor.getData()).toContain('hi');

		await new Promise<void>(resolve => queueMicrotask(resolve));
		editor.execute('undo');
		expect(editor.getData()).not.toContain('hi');
	});

	it('bold command toggles committed HTML', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>word</p>' });

		editor.model.change(writer => {
			const paragraph = editor!.model.getRoot('main')!.getChild(0) as model.Element;
			writer.setSelection(writer.createRangeIn(paragraph));
		});
		editor.execute('bold');
		expect(editor.getData()).toContain('<strong>word</strong>');
	});

	it('converts code-block newlines to hard breaks when leaving code block mode', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			initialData: '<pre><code class="language-plaintext">one\ntwo</code></pre>',
		});
		const root = editor.model.getRoot('main')!;
		const codeBlock = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(codeBlock, 'end'));
		});

		editor.execute('heading', { value: 'paragraph' });

		expect(editor.getData()).toBe('<p>one<br>two</p>');

		editor.setData('<pre><code class="language-plaintext">alpha\nbeta</code></pre>');
		const secondCodeBlock = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(secondCodeBlock));
		});

		editor.execute('codeBlock');

		expect(editor.getData()).toBe('<p>alpha<br>beta</p>');
	});

	it('two EditorState OT merge fixture converges (engine acceptance)', async () => {
		const docA = new model.Document();
		const docB = new model.Document();
		const rootA = docA.createRoot('$root', 'main');
		const rootB = docB.createRoot('$root', 'main');
		docA.change(writer => {
			writer.insertElement('paragraph', rootA, 0);
			writer.insertText('Hello', {}, rootA.getChild(0)!, 0);
		});
		docB.change(writer => {
			writer.insertElement('paragraph', rootB, 0);
			writer.insertText('Hello', {}, rootB.getChild(0)!, 0);
		});

		const { transform, OperationFactory } = model.operation;
		type Operation = model.operation.Operation;

		const opsA: Operation[] = [];
		const opsB: Operation[] = [];
		docA.on('change:data', (_evt, payload: model.ChangeDataPayload) => {
			opsA.push(...payload.operations);
		});
		docB.on('change:data', (_evt, payload: model.ChangeDataPayload) => {
			opsB.push(...payload.operations);
		});

		docA.change(writer => {
			writer.insertText('A', {}, rootA.getChild(0)!, 'end');
		});
		docB.change(writer => {
			writer.insertText('B', {}, rootB.getChild(0)!, 'end');
		});

		const transit = (op: Operation, target: model.Document): Operation | null => {
			try {
				return OperationFactory.fromJSON(op.toJSON(), target);
			} catch {
				return null;
			}
		};

		const mergeInto = (
			target: model.Document,
			incoming: Operation[],
			local: Operation[],
			aIsStrong: boolean,
		): void => {
			for (const peer of incoming) {
				const transited = transit(peer, target);
				if (!transited) continue;
				let current: Operation[] = [transited];
				for (const localOp of local) {
					const next: Operation[] = [];
					for (const c of current) {
						next.push(...transform(c, localOp, { aIsStrong }));
					}
					current = next;
				}
				target.change(() => {
					for (const op of current) op._execute();
				});
			}
		};

		mergeInto(docA, opsB, opsA, false);
		mergeInto(docB, opsA, opsB, true);

		expect(JSON.stringify(rootA.toJSON())).toBe(JSON.stringify(rootB.toJSON()));
	});

	it('strips linked inline images from table and image captions (#9794)', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		const pixel =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

		editor.setData(
			`<table><caption><a href="https://example.test"><img src="${pixel}" alt="inline"></a></caption><tr><td><p>Cell</p></td></tr></table>` +
				`<figure class="image"><img src="${pixel}" alt="outer"><figcaption><a href="https://example.test"><img src="${pixel}" alt="cap"></a></figcaption></figure>`,
		);

		expect(collectImagesNestedInCaptions(editor)).toEqual([]);
		const data = editor.getData();
		expect(data).toContain('<caption>inline</caption>');
		expect(data).toContain('<figcaption>cap</figcaption>');
		expect(data).not.toContain('<caption><a');
		expect(data).not.toContain('<caption><img');
		expect(data).not.toContain('<figcaption><a');
		expect(data).not.toContain('<figcaption><img');
	});
});

function collectImagesNestedInCaptions(editor: ClassicEditor): string[] {
	const hits: string[] = [];
	const root = editor.model.getRoot('main')!;

	function walk(node: model.Node, ancestors: string[]): void {
		if (!(node instanceof model.Element)) return;
		const nextAncestors = [...ancestors, node.name];
		if (node.name === 'imageInline' && ancestors.some(name => name === 'tableCaption' || name === 'imageCaption')) {
			hits.push(`${ancestors.join('>')}>${node.name}`);
		}
		for (const child of node.getChildren()) walk(child, nextAncestors);
	}

	for (const child of root.getChildren()) walk(child, []);
	return hits;
}
