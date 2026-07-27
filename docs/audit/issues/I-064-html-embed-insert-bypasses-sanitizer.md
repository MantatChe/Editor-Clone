<!-- SPDX-License-Identifier: MIT -->

# I-064 · `@editor-clone/html-embed`: command insert bypasses dataprocessor sanitization

|               |                                                 |
| ------------- | ----------------------------------------------- |
| Severity      | 🚨 critical (stored XSS via `getData()` output) |
| Status        | open                                            |
| Discovered by | `docs/audit/per-package/html-md-io.md`          |
| Affects       | `@editor-clone/html-embed`                         |
| Linked spec   | _none yet_                                      |

## Observation

`html-embed` has two paths into the model:

| Path                                                  | Sanitization                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------- |
| `editor.setData()` / paste                            | `HtmlDataProcessor.toView()` → DOMPurify → upcast                   |
| `InsertHtmlEmbedCommand.execute()` / dialog `execute` | **None** — `normalizeHtmlEmbedContent()` only checks non-empty trim |

`inserthtmlembedcommand.ts:17-29` writes `options.html` directly to `HTML_CONTENT_ATTRIBUTE`. The dialog (`htmlembeddialogview.ts:111-118`) validates non-empty only.

Data downcast (`embedconversion.ts:69-74`) emits stored HTML via `createRawViewElementFromHtml(html)` — full markup in `getData()` output. `HtmlDataProcessor.toData()` does not re-sanitize egress.

**Editing preview** uses `sanitizeHtmlEmbedPreview()` which strips `<script…></script>` via regex only, then injects into `<iframe sandbox="" srcdoc="…">`. Preview mitigates in-editor script execution; **stored data HTML is unaffected**.

## Why it matters

A user (or integrator API caller) executing:

```ts
editor.execute('htmlEmbed', {
  html: '<div class="raw-html-embed" data-editor-clone-html-embed="true"><img src=x onerror=alert(1)></div>',
});
```

…stores hostile markup in the model. `editor.getData()` returns it verbatim. When that HTML is rendered on a host page (CMS preview, email, published article), event handlers and other vectors execute outside the editor's sandboxed iframe.

This is the most direct stored-XSS path in the P8 I/O batch because it **never passes through DOMPurify**.

## Audit-side suggestions

1. **Run embed HTML through the same sanitizer as ingest** before writing to the model — e.g. round-trip through `HtmlDataProcessor.toView()` + capture outerHTML, or extract a shared `sanitizeUntrustedHtml()` helper from the dataprocessor.
2. **Expand `sanitizeHtmlEmbedPreview`** beyond script tags (align with `_stripForbiddenNodes` / DOMPurify policy) — defense-in-depth for `srcdoc`.
3. **Negative tests:** command-insert `<script>`, `<img onerror>`, `<svg onload>`, `javascript:` href → assert `getData()` is clean.
4. **Optional:** reject insert when sanitized output differs from input (inform user content was modified).

## Out of scope

- Whether embed should exist at all — product feature.
- Sandboxed iframe preview UX — separate from data output trust.

## Promotion path

Blocker-class fix for any deployment exposing HTML embed to non-admin users. Can land as a focused security patch to `InsertHtmlEmbedCommand` + `embedutils`.
