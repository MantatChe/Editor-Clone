# P16-S03 — Import from Word (.docx)

Status: implemented in the clean-room P16 import/export stack.

## Scope

- `@editor-clone/import-server` accepts `.docx` bytes and converts them to HTML server-side with `mammoth`.
- `@editor-clone/import-word` registers an `importWord` command that posts a browser `File`/`Blob`/`ArrayBuffer` to the server and applies the returned HTML via `editor.setData()` by default.
- Tests cover the Paste from Office Word-list corpus by round-tripping the corpus HTML through the local Word exporter, then importing the generated `.docx` back to semantic HTML.

## Server contract

The reference Fastify server exposes:

- `POST /word/html`
- `POST /import/word`
- `POST /import/word/html`

Supported request forms:

1. JSON `{ dataBase64, filename?, options? }`.
2. Raw `application/vnd.openxmlformats-officedocument.wordprocessingml.document` body.
3. Raw `application/octet-stream` body.

Response:

```json
{
  "html": "<p>Imported</p>",
  "filename": "document.docx",
  "mimeType": "text/html",
  "messages": []
}
```

## Client contract

```ts
await editor.execute('importWord', { file: input.files![0] });
await editor.execute('importWord', { file: buffer, apply: false });
```

`apply` defaults to `true`; set it to `false` to inspect conversion output without replacing editor data.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used. The implementation uses only local clean-room packages and permissively licensed third-party dependencies declared in the repository allowlist.
