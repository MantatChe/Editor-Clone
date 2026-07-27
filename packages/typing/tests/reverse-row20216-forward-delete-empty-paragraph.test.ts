import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, TypingTestEditor } from './_helpers.js';

describe('reverse row 20216 / quill#871 forward-delete empty paragraph', () => {
  it('removes the empty paragraph without losing the caret or throwing', async () => {
    const editor = await TypingTestEditor.create();
    editor.setData('<p>para1</p><p></p><p>para3</p>');
    const root = editor.model.getRoot('main')!;
    const middle = root.getChild(1) as model.Element;
    editor.model.change(writer => writer.setSelection(writer.createPositionAt(middle, 0)));
    const domRoot = document.createElement('div');
    document.body.appendChild(domRoot);
    const mounted = mountViewObservers(editor, domRoot);

    expect(() => dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentForward' })).not.toThrow();
    expect(editor.getData()).toBe('<p>para1</p><p>para3</p>');
    expect(editor.model.selection.getFirstPosition()?.parent).toBe(editor.model.getRoot('main')!.getChild(1));
    expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

    mounted.destroy();
    domRoot.remove();
    await editor.destroy();
  });
});
