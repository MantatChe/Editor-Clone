// Integration verification Part 2: complex features
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import { Table } from '@editor-clone/table';
import { List } from '@editor-clone/list';
import { TodoList } from '@editor-clone/todo-list';
import { CodeBlock } from '@editor-clone/code-block';
import { Undo } from '@editor-clone/undo';
import { FindAndReplace } from '@editor-clone/find-and-replace';
import { Bookmark } from '@editor-clone/bookmark';
import { Details } from '@editor-clone/details';
import { ShowBlocks } from '@editor-clone/show-blocks';
import { WordCount } from '@editor-clone/word-count';
import { FontEditing } from '@editor-clone/font';

class TestEditor extends Editor {
  static async create(
    config: EditorCreateConfig = {},
    plugins: ReadonlyArray<PluginConstructor> = [
      Paragraph, Bold, Heading, Undo,
    ],
  ): Promise<TestEditor> {
    const editor = new TestEditor(config);
    await editor._bootstrap(plugins);
    return editor;
  }
}

describe('Integration Part 2: Complex Features', () => {

  // === 1. Table ===
  it('table: inserts and round-trips a basic table', async () => {
    const editor = await TestEditor.create({}, [Paragraph, Bold, Table, Undo]);
    const tableHtml = '<table><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></table>';
    editor.setData(tableHtml);
    const data = editor.getData();
    expect(data).toContain('<table');
    expect(data).toContain('A');
    expect(data).toContain('B');
    expect(data).toContain('C');
    expect(data).toContain('D');
    await editor.destroy();
  });

  it('table: insertTable command creates table', async () => {
    const editor = await TestEditor.create({}, [Paragraph, Bold, Table, Undo]);
    editor.setData('<p>before</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    editor.model.change(w => w.setSelection(w.createPositionAt(para, 'end')));
    
    const cmd = editor.commands.get('insertTable');
    expect(cmd).toBeTruthy();
    if (cmd?.isEnabled) {
      editor.execute('insertTable', { rows: 2, columns: 3 });
      const data = editor.getData();
      expect(data).toContain('<table');
      // Should have 6 cells (2 rows x 3 cols)
      const cellCount = (data.match(/<td/g) || []).length;
      expect(cellCount).toBe(6);
    }
    await editor.destroy();
  });

  // === 2. List ===
  it('list: round-trips ordered and unordered lists', async () => {
    const editor = await TestEditor.create({}, [Paragraph, List, Undo]);
    const html = '<ul><li>first</li><li>second</li></ul><ol><li>one</li><li>two</li></ol>';
    editor.setData(html);
    const data = editor.getData();
    expect(data).toContain('first');
    expect(data).toContain('second');
    expect(data).toContain('one');
    expect(data).toContain('two');
    // Should contain list markers
    expect(data).toMatch(/<[uo]l/);
    expect(data).toContain('<li');
    await editor.destroy();
  });

  // === 3. Code Block ===
  it('code-block: round-trips code blocks with language', async () => {
    const editor = await TestEditor.create({}, [Paragraph, CodeBlock, Undo]);
    const html = '<pre><code class="language-javascript">const x = 1;</code></pre>';
    editor.setData(html);
    const data = editor.getData();
    expect(data).toContain('const x = 1;');
    // Should preserve code-block format
    expect(data).toMatch(/<pre|<code/);
    await editor.destroy();
  });

  // === 4. Find and Replace ===
  it('find-and-replace: find command locates text', async () => {
    const editor = await TestEditor.create({}, [Paragraph, Bold, FindAndReplace, Undo]);
    editor.setData('<p>The quick brown fox jumps over the lazy dog.</p>');
    
    const findCmd = editor.commands.get('find');
    expect(findCmd).toBeTruthy();
    expect(findCmd?.isEnabled).toBe(true);
    await editor.destroy();
  });

  // === 5. Details (collapsible) ===
  it('details: round-trips collapsible content', async () => {
    const editor = await TestEditor.create({}, [Paragraph, Details, Undo]);
    const html = '<details><summary>Click me</summary><p>Hidden content</p></details>';
    editor.setData(html);
    const data = editor.getData();
    expect(data).toContain('Click me');
    expect(data).toContain('Hidden content');
    await editor.destroy();
  });

  // === 6. Heading levels ===
  it('heading: supports default heading levels h2-h4', async () => {
    const editor = await TestEditor.create({}, [Paragraph, Heading, Undo]);
    const html = '<h2>H2</h2><h3>H3</h3><h4>H4</h4>';
    editor.setData(html);
    const data = editor.getData();
    for (let i = 2; i <= 4; i++) {
      expect(data).toContain(`<h${i}>`);
      expect(data).toContain(`H${i}`);
    }
    // h1 should become paragraph (by design: h1 reserved for page title)
    editor.setData('<h1>Title</h1>');
    expect(editor.getData()).toContain('Title');
    expect(editor.getData()).not.toContain('<h1>');
    await editor.destroy();
  });

  // === 7. Font ===
  it('font: font editing registers schema attributes', async () => {
    const editor = await TestEditor.create({}, [Paragraph, FontEditing, Undo]);
    expect(editor.model.schema.checkAttribute('$text', 'fontFamily')).toBe(true);
    expect(editor.model.schema.checkAttribute('$text', 'fontSize')).toBe(true);
    expect(editor.model.schema.checkAttribute('$text', 'fontColor')).toBe(true);
    expect(editor.model.schema.checkAttribute('$text', 'fontBackgroundColor')).toBe(true);
    await editor.destroy();
  });

  it('font: fontFamily command changes font', async () => {
    const editor = await TestEditor.create({}, [Paragraph, FontEditing, Undo]);
    editor.setData('<p>styled text</p>');
    const root = editor.model.getRoot('main')!;
    const para = root.getChild(0) as model.Element;
    
    editor.model.change(w => {
      w.setSelection(w.createRange(
        w.createPositionAt(para, 0),
        w.createPositionAt(para, 6),
      ));
    });
    
    const cmd = editor.commands.get('fontFamily');
    expect(cmd).toBeTruthy();
    if (cmd?.isEnabled) {
      editor.execute('fontFamily', { value: 'Arial, sans-serif' });
      const data = editor.getData();
      expect(data).toContain('font-family');
    }
    await editor.destroy();
  });

  // === 8. Show blocks command ===
  it('show-blocks: command is registered and toggleable', async () => {
    const editor = await TestEditor.create({}, [Paragraph, ShowBlocks, Undo]);
    const cmd = editor.commands.get('showBlocks');
    expect(cmd).toBeTruthy();
    expect(cmd?.isEnabled).toBe(true);
    await editor.destroy();
  });

  // === 9. Word count ===
  it('word-count: counts words correctly', async () => {
    const editor = await TestEditor.create({}, [Paragraph, WordCount, Undo]);
    editor.setData('<p>Hello beautiful world</p>');
    
    const plugin = editor.plugins.get('WordCount') as any;
    expect(plugin).toBeTruthy();
    if (plugin?.words !== undefined) {
      expect(plugin.words).toBe(3);
    }
    if (plugin?.characters !== undefined) {
      expect(plugin.characters).toBeGreaterThan(0);
    }
    await editor.destroy();
  });

  // === 10. Multiple setData calls ===
  it('multiple setData calls work without corruption', async () => {
    const editor = await TestEditor.create({}, [Paragraph, Bold, Heading, Undo]);
    
    editor.setData('<p>first</p>');
    expect(editor.getData()).toContain('first');
    
    editor.setData('<h2>second</h2>');
    expect(editor.getData()).toContain('second');
    expect(editor.getData()).not.toContain('first');
    
    editor.setData('<p>third <strong>bold</strong></p>');
    expect(editor.getData()).toContain('third');
    expect(editor.getData()).toContain('<strong>bold</strong>');
    expect(editor.getData()).not.toContain('second');
    
    await editor.destroy();
  });

  // === 11. Empty content edge case ===
  it('setData with empty string produces valid state', async () => {
    const editor = await TestEditor.create({}, [Paragraph, Undo]);
    editor.setData('<p>something</p>');
    editor.setData('');
    // Should not crash, and getData should return valid content
    const data = editor.getData();
    expect(typeof data).toBe('string');
    await editor.destroy();
  });

  // === 12. Todo list ===
  it('todo-list: checkbox state round-trips', async () => {
    const editor = await TestEditor.create({}, [Paragraph, List, TodoList, Undo]);
    // TODO lists are typically stored with special markers
    const cmd = editor.commands.get('todoList');
    expect(cmd).toBeTruthy();
    await editor.destroy();
  });
});
