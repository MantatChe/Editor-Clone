// Integration verification: create a real editor and test key features end-to-end
import { describe, it, expect } from 'vitest';
import { Editor, type EditorConfig, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold, Italic, Underline } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import { BlockQuote } from '@editor-clone/block-quote';
import { Link } from '@editor-clone/link';
import { Alignment } from '@editor-clone/alignment';
import { HorizontalLine } from '@editor-clone/horizontal-line';
import { SelectAll } from '@editor-clone/select-all';
import { Undo } from '@editor-clone/undo';
import { Enter } from '@editor-clone/enter';
import { HardBreak } from '@editor-clone/hard-break';
import { PageBreak } from '@editor-clone/page-break';

class TestEditor extends Editor {
  static async create(
    config: EditorCreateConfig = {},
    plugins: ReadonlyArray<PluginConstructor> = [
      Paragraph, Bold, Italic, Underline, Heading,
      BlockQuote, Link, Alignment, HorizontalLine,
      SelectAll, Undo, Enter, HardBreak, PageBreak,
    ],
  ): Promise<TestEditor> {
    const editor = new TestEditor(config);
    await editor._bootstrap(plugins);
    return editor;
  }
}

describe('Integration: End-to-End Feature Verification', () => {
  it('row 11116 / reference-editor#11295 exposes EditorConfig as a public config type alias', () => {
    const config = { initialData: '<p>typed</p>' } satisfies EditorConfig;
    expect(config.initialData).toBe('<p>typed</p>');
  });

  // === 1. Basic text formatting ===
  it('bold command applies and round-trips', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>hello world</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    // Select "hello"
    editor.model.change(w => {
      w.setSelection(w.createRange(
        w.createPositionAt(para, 0),
        w.createPositionAt(para, 5),
      ));
    });
    
    editor.execute('bold');
    const data = editor.getData();
    expect(data).toContain('<strong>hello</strong>');
    expect(data).toContain('world');
    await editor.destroy();
  });

  it('italic command applies correctly', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>test text</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createRange(
        w.createPositionAt(para, 0),
        w.createPositionAt(para, 4),
      ));
    });
    
    editor.execute('italic');
    expect(editor.getData()).toContain('<em>test</em>');
    await editor.destroy();
  });

  // === 2. setData / getData round-trip ===
  it('round-trips complex HTML through setData/getData', async () => {
    const editor = await TestEditor.create();
    const html = '<h2>Title</h2><p>A <strong>bold</strong> and <em>italic</em> paragraph.</p><blockquote><p>A quote</p></blockquote>';
    editor.setData(html);
    const out = editor.getData();
    
    expect(out).toContain('Title');
    expect(out).toContain('<strong>bold</strong>');
    expect(out).toContain('<em>italic</em>');
    expect(out).toContain('A quote');
    await editor.destroy();
  });

  // === 3. Heading ===
  it('heading command switches paragraph to heading', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>My Title</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createPositionAt(para, 0));
    });
    
    editor.execute('heading', { value: 'heading2' });
    expect(editor.getData()).toContain('<h2>My Title</h2>');
    await editor.destroy();
  });

  // === 4. Block quote ===
  it('blockQuote command wraps paragraph', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>quoted text</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createPositionAt(para, 0));
    });
    
    editor.execute('blockQuote');
    const data = editor.getData();
    expect(data).toContain('<blockquote>');
    expect(data).toContain('quoted text');
    await editor.destroy();
  });

  // === 5. Undo / Redo ===
  it('undo reverses bold, redo re-applies it', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>test</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createRange(
        w.createPositionAt(para, 0),
        w.createPositionAt(para, 4),
      ));
    });
    
    const before = editor.getData();
    editor.execute('bold');
    expect(editor.getData()).toContain('<strong>');
    
    editor.execute('undo');
    expect(editor.getData()).toBe(before);
    
    editor.execute('redo');
    expect(editor.getData()).toContain('<strong>');
    await editor.destroy();
  });

  // === 6. Horizontal line ===
  it('insertHorizontalLine inserts an HR', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>above</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createPositionAt(para, 'end'));
    });
    
    editor.execute('horizontalLine');
    expect(editor.getData()).toContain('<hr>');
    await editor.destroy();
  });

  // === 7. Alignment ===
  it('alignment command sets text-align', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>centered</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createPositionAt(para, 0));
    });
    
    editor.execute('alignment', { value: 'center' });
    const data = editor.getData();
    expect(data).toMatch(/text-align:\s*center/);
    await editor.destroy();
  });

  // === 8. Select All ===
  it('selectAll selects all content', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>first</p><p>second</p>');
    
    editor.execute('selectAll');
    const range = editor.model.selection.getFirstRange();
    expect(range).toBeTruthy();
    const root = editor.model.getRoot('main')!;
    expect(range!.start.offset).toBe(0);
    expect(range!.end.parent).toBe(root);
    await editor.destroy();
  });

  // === 9. setData is an undoable whole-document replacement ===
  it('setData clears stale history but keeps the replacement undoable', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>initial</p>');
    
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    editor.model.change(w => {
      w.setSelection(w.createRange(
        w.createPositionAt(para, 0),
        w.createPositionAt(para, 7),
      ));
    });
    editor.execute('bold');
    expect(editor.getData()).toContain('<strong>');
    
    editor.setData('<p>fresh start</p>');
    const undoCmd = editor.commands.get('undo');
    expect(undoCmd?.isEnabled).toBe(true);
    editor.execute('undo');
    expect(editor.getData()).toContain('<strong>');
    await editor.destroy();
  });

  // === 10. Page break ===
  it('insertPageBreak inserts a page break element', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>page one</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createPositionAt(para, 'end'));
    });
    
    editor.execute('pageBreak');
    const data = editor.getData();
    expect(data).toContain('page-break');
    await editor.destroy();
  });

  // === 11. Multiple formatting stacks ===
  it('bold + italic applied together', async () => {
    const editor = await TestEditor.create();
    editor.setData('<p>mixed</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createRange(
        w.createPositionAt(para, 0),
        w.createPositionAt(para, 5),
      ));
    });
    
    editor.execute('bold');
    
    // Re-select after bold (command collapses selection -- standard behavior)
    editor.model.change(w => {
      w.setSelection(w.createRange(
        w.createPositionAt(para, 0),
        w.createPositionAt(para, 5),
      ));
    });
    
    editor.execute('italic');
    const data = editor.getData();
    expect(data).toContain('<strong>');
    expect(data).toContain('<em>');
    await editor.destroy();
  });

  // === 12. Hard break ===  
  it('hard break schema is registered', async () => {
    const editor = await TestEditor.create();
    expect(editor.model.schema.isRegistered('hardBreak')).toBe(true);
    // checkChild needs a real Element, not a string
    const root = editor.model.getRoot('main')!;
    editor.setData('<p>text</p>');
    const para = root.getChild(0) as model.Element;
    expect(editor.model.schema.checkChild(para, 'hardBreak')).toBe(true);
    await editor.destroy();
  });

  // === 13. Empty editor ===
  it('empty editor produces empty paragraph', async () => {
    const editor = await TestEditor.create();
    const data = editor.getData();
    expect(data === '' || data === '<p>&nbsp;</p>' || data === '<p></p>').toBe(true);
    await editor.destroy();
  });
});
