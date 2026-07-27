# @editor-clone/export-word

Client adapter and command for exporting serialized editor HTML to `.docx` through the reference export server.

## Inline styles for email-oriented export

P16-S04 adds a reusable `inlineStyles()` helper and wires it into the `exportWord` command. This is useful when the exported HTML also has to be reused in email pipelines that need CSS directly on each element.

```ts
import { ExportWord, inlineStyles } from '@editor-clone/export-word';

const html = inlineStyles('<style>.lead{color:red}</style><p class="lead">Hello</p>');
// => '<p class="lead" style="color: red;">Hello</p>'

const editor = await ClassicEditor.create(element, {
  plugins: [ExportWord],
  exportWord: {
    endpoint: '/word/docx',
    inlineStyles: {
      styleSheets: ['.lead { color: red; font-weight: 700; }'],
      removeStyleElements: true,
    },
  },
});

await editor.execute('exportWord', { filename: 'styled-document' });
```

`inlineStyles` accepts embedded `<style>` elements, external stylesheet strings, grouped selectors, specificity/cascade order, `!important`, optional conditional-rule flattening, and existing inline-style preservation.
