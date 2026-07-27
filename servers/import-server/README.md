# @editor-clone/import-server

Reference clean-room Word import server for P16-S03. It accepts `.docx` bytes, converts them to semantic HTML with server-side `mammoth`, and returns JSON that client adapters can feed into `editor.setData()`.

## Endpoints

`createImportFastifyServer()` registers:

- `POST /word/html`
- `POST /import/word`
- `POST /import/word/html`

JSON request shape:

```json
{
  "dataBase64": "UEsDB...",
  "filename": "document.docx"
}
```

The same routes also accept raw `application/vnd.openxmlformats-officedocument.wordprocessingml.document` or `application/octet-stream` bodies. The response is:

```json
{
  "html": "<p>Hello</p>",
  "filename": "document.docx",
  "mimeType": "text/html",
  "messages": []
}
```

The implementation is independent from the reference editor vendor code and uses only permissively licensed server-side document-conversion dependencies.
