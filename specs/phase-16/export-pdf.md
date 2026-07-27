# P16-S02 Export to PDF

- Adds `@editor-clone/export-pdf`, a client adapter/plugin that posts serialized editor HTML to a configured export endpoint or injected client and returns a PDF Blob.
- Extends `@editor-clone/export-server` with `/pdf`, `/pdf/document`, and `/export/pdf` endpoints.
- The PDF path renders paragraphs/headings, bold/italic text, bullet/numbered lists, tables, and embedded data-image media.
- Page size, margins, header, and footer are configurable and covered by fidelity tests.
