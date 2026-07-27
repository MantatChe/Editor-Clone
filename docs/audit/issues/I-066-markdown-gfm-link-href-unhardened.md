<!-- SPDX-License-Identifier: MIT -->

# I-066 · `@editor-clone/markdown-gfm`: link href serialization bypasses URL hardening; no XSS negative tests

|               |                                                               |
| ------------- | ------------------------------------------------------------- |
| Severity      | 🟧 medium (ingest protected by DOMPurify; egress + tests gap) |
| Status        | open                                                          |
| Discovered by | `docs/audit/per-package/html-md-io.md`                        |
| Affects       | `@editor-clone/markdown-gfm`                                     |
| Linked spec   | _none yet_                                                    |

## Observation

`packages/markdown-gfm/` (581 LOC, 13 tests) converts Markdown ↔ HTML via `marked` + custom serializers.

**Ingest:** `parseMarkdownToHtml()` → `HtmlDataProcessor.toView()` (DOMPurify). `[click](javascript:alert(1))` becomes HTML then is sanitized on `setData()` — generally safe.

**Egress:** `htmlToMarkdown()` (`htmltomarkdown.ts:245-248`) serializes links as:

```ts
if (tag === 'a') {
  const href = element.getAttribute('href') ?? '';
  const text = serializeInlineChildren(element) || href;
  return href ? `[${text}](${href})` : text;
}
```

No call to `@editor-clone/link`'s `normalizeLinkHref` (the repo's hardened URL allowlist + canonicalization — see `docs/audit/per-package/links.md`).

If the HTML intermediate contains a hostile `href` (dataprocessor regression, another plugin's downcast, manual model mutation), **Markdown egress preserves it verbatim**. Downstream consumers rendering Markdown → HTML without sanitization inherit the vector.

**Tests:** 13 functional cases (bold, math, admonitions, tables, tasks). **Zero** end-to-end tests for `javascript:` / `data:` links in Markdown input or HTML→Markdown egress.

## Why it matters

Markdown I/O is often used in docs pipelines where Markdown is the system of record. A `javascript:` URL in stored `.md` files can survive years and execute when rendered by a different tool. Defense-in-depth at egress costs one function call and prevents trust leakage between packages.

## Audit-side suggestions

1. Route `<a href>` through `normalizeLinkHref` on serialize; omit link syntax when normalization returns `null`.
2. Add table-driven tests: Markdown `[x](javascript:alert(1))` → `setData` → `getData` → assert no `javascript:` in output.
3. Add egress test: HTML with sanitized link round-trips; HTML with stripped link becomes plain text in MD.
4. Document that ingest safety depends on dataprocessor + marked output jointly.

## Out of scope

- Full CommonMark compliance / lossy serializer gaps for rare HTML elements.
- marked library upgrades — separate dependency review.

## Promotion path

Small fix + tests; natural companion to link package hardening (I-022).
