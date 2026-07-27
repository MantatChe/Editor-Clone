# @editor-clone/import-word

Client-side adapter for P16-S03 Word import.

```ts
import { ImportWord } from '@editor-clone/import-word';

const editor = await ClassicEditor.create(element, {
  plugins: [ImportWord],
  importWord: { endpoint: '/import/word' },
});

await editor.execute('importWord', { file: input.files![0] });
```

The command reads a browser `File`/`Blob` or an `ArrayBuffer`, posts it to the import server, and applies the returned HTML with `editor.setData()` by default. Pass `{ apply: false }` to inspect the converted HTML without mutating the editor.
