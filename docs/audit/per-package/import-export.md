<!-- SPDX-License-Identifier: MIT -->

# Import and export — `export-pdf` / `export-word` / `import-word`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the three P16 import/export packages. Sub-feature names are marketing-level identifiers from this repo's README (Phase 16 — Import/export pipelines).

## Headline

| Package       |  Files |       LOC |  Tests | Auto | Real                                                          |
| ------------- | -----: | --------: | -----: | ---- | ------------------------------------------------------------- |
| `export-pdf`  |      7 |       381 |      4 | 🟦   | **🟧** ↑ (server-roundtrip client; no client-side renderer)   |
| `export-word` |     14 |       886 |     11 | 🟦   | **🟦** ✅ (substantial inline-styles engine + export client)  |
| `import-word` |      7 |       386 |      4 | 🟦   | **🟧** ↑ (server-roundtrip import; no in-browser DOCX parser) |
| **TOTAL**     | **28** | **1,653** | **19** |      |                                                               |

All three packages follow the same architectural pattern: a thin editor plugin + command that serializes editor HTML (or accepts explicit HTML/file input) and delegates conversion to an injectable HTTP client or custom integrator client. **None use `static-renderer` or reimplement model dataDowncast** — export sends `editor.getData()` HTML strings; import applies returned HTML through `editor.setData()`.

## Per-package deep dive

### `export-pdf` (381 LOC, 4 tests, 🟧)

**Entry:** `ExportPdf` plugin registers `ExportPdfCommand` backed by `HttpPdfExportClient` or custom `PdfExportClient`.

**Command:** reads `editor.getData()` (or override `html`), merges config defaults for `title`, `creator`, `filename`, `pageSize`, `margins`, `header`, `footer`, calls client, optionally triggers browser download via ephemeral `<a download>` with `rel="noopener"`.

**Client:** `HttpPdfExportClient` POSTs JSON to configured endpoint, reads PDF blob, normalizes MIME to `application/pdf`, extracts filename from `Content-Disposition` (UTF-8 and ASCII forms) or falls back to sanitized request filename.

**Security:** `normalizeFilename()` strips control chars, non-safe charset, caps length — no path traversal in download name. **Server trust model:** integrator's PDF service receives full editor HTML; no client-side HTML scrub before POST beyond what `getData()` already serialized.

**Tests:** mock client integration, fetch blob path, disposition parsing, config-missing error. No negative HTTP status matrix.

### `export-word` (886 LOC, 11 tests, 🟦)

**Entry:** `ExportWord` plugin + `ExportWordCommand`.

**Command:** optionally runs **`inlineStyles()`** before export — the package's largest subsystem (~500 LOC across `inline-styles/`). Parses embedded `<style>` blocks and external stylesheet strings, computes selector specificity, respects `!important`, merges with existing inline styles per config flags (`preserveExistingInlineStyles`, `inlineConditionalRules`). Then POSTs HTML JSON to Word export endpoint.

**Why inline styles matter:** Word converters often ignore `<style>` blocks; inlining is a real conversion prerequisite, not cosmetic. Tests cover cascade order, at-rules, URL values with semicolons, full document serialization.

**Client:** mirrors PDF — `HttpWordExportClient`, disposition filename parsing, `.docx` MIME normalization.

**Security:** filename sanitizer same pattern as PDF. CSS parser operates on integrator-supplied stylesheet strings — hostile `@import` or `url(javascript:…)` in stylesheet config is integrator's problem; parsed declarations are written as inline `style` attributes without additional URL protocol filtering beyond what the CSS parser emits.

**Tests:** 7 inline-styles unit tests + 4 export command/client tests — best test density in this category.

### `import-word` (386 LOC, 4 tests, 🟧)

**Entry:** `ImportWord` plugin + `ImportWordCommand`.

**Command:** requires `file` option (Blob, ArrayBuffer, or typed array). Forwards `styleMap`, `includeDefaultStyleMap`, `includeEmbeddedStyleMap`, `ignoreEmptyParagraphs` to client. Applies returned HTML via `editor.setData()` when `apply !== false`.

**Client:** `HttpWordImportClient` base64-encodes file bytes (`bytesToBase64` with chunked char conversion), POSTs JSON `{ dataBase64, filename, options }`, accepts JSON `{ html, messages }` or raw HTML text response.

**Security model:** **no client-side DOCX/ZIP parsing** — XXE, ZIP-slip, and macro extraction risks are delegated entirely to the import server. Returned HTML enters the editor through the standard data pipeline (upcast sanitization depends on `@editor-clone/engine` HTML processor strength, not this package). **No file size cap** before base64 encoding — a multi-GB file will exhaust browser memory during `bytesToBase64`.

**Tests:** mock client apply/skip-apply, HTTP JSON roundtrip, config errors. No oversized-file or malformed-server-HTML tests.

## Real gaps

### Export

1. **Server-only PDF/Word conversion** — no offline/client-side path; integrator must host conversion services (in-repo example servers under `servers/` exist but are outside these packages).
2. **`static-renderer` unused** — export commands use `getData()` HTML, not a dedicated static rendering pipeline; complex widget markup depends on dataDowncast fidelity at export time.
3. **Duplicated client boilerplate** — `HttpPdfExportClient` and `HttpWordExportClient` share nearly identical fetch/disposition/MIME logic; `downloadBlob()` duplicated between PDF and Word commands.
4. **Thin PDF/import HTTP tests** — 4 tests each; error branches (413, 500, malformed JSON) untested.

### Import

1. **No in-browser DOCX parser** — by design, but means import is non-functional without a backend.
2. **Unbounded file read before POST** — `sourceToBytes` + `bytesToBase64` loads entire file into memory with no size guard (I-044).
3. **Returned HTML trust** — relies on editor upcast to sanitize server HTML; no explicit post-import scrub hook in this package.
4. **Style map passthrough** — options forwarded to server; no validation of style-map grammar client-side.

### Cross-cutting

1. **No shared export/import client base** — three parallel `fetch` + JSON wrappers.
2. **Conversion tables not reused** — Word export does not walk the model; Word import does not use conversion upcast tables directly — both are HTML-string bridges.

## Sub-feature checklist (README Phase 16)

| Sub-feature                | Package     | Status | Notes                                   |
| -------------------------- | ----------- | ------ | --------------------------------------- |
| Export PDF command         | export-pdf  | ✅     | server client                           |
| Export Word command        | export-word | ✅     | server client                           |
| Inline CSS for Word export | export-word | ✅     | specificity-aware engine                |
| Import Word command        | import-word | ✅     | server client                           |
| Style map configuration    | import-word | ✅     | forwarded to server                     |
| Client-side DOCX parsing   | —           | ❌     | intentionally server-delegated          |
| Client-side PDF generation | —           | ❌     | intentionally server-delegated          |
| Download trigger           | export-\*   | ✅     | optional `download` flag                |
| Filename sanitization      | export-\*   | ✅     | control-char strip, extension normalize |

## Verdict

- **`export-pdf`:** **🟧** — correct thin client for server-side PDF; adequate for integrators who host a converter. Test coverage is minimal.
- **`export-word`:** **🟦** — strongest package in this batch thanks to the inline-styles subsystem with real cascade logic and solid tests. Export client itself remains thin.
- **`import-word`:** **🟧** — clean command/client split, but unbounded in-memory base64 encoding is a browser DoS footgun (I-044).

**1 issue filed: I-044 (import-word unbounded file buffering).** Duplicated export client code is maintainability debt, not filed as a defect.
