<!-- SPDX-License-Identifier: MIT -->

# I-067 · `@editor-clone/full-page-html`: `<head>` envelope bypasses body sanitizer with no trust-boundary docs

|               |                                                                   |
| ------------- | ----------------------------------------------------------------- |
| Severity      | 🏗️ architecture (intentional split; integrator risk undocumented) |
| Status        | open                                                              |
| Discovered by | `docs/audit/per-package/html-md-io.md`                            |
| Affects       | `@editor-clone/full-page-html`                                       |
| Linked spec   | _none yet_                                                        |

## Observation

`FullPageHtmlDataProcessor` (`fullpagehtmldataprocessor.ts`) splits documents in `parseFullPageHtml()`:

- **`<head>…</head>`** — extracted as raw substring into `FullPageSnapshot.headHtml`; **never passes through DOMPurify**.
- **Body inner HTML** — routed through `HtmlDataProcessor.toView()` (sanitized ingest).

`serializeFullPageHtml()` reassembles head verbatim. Tests explicitly verify preservation of `<link rel="stylesheet">`, `<meta name="viewport">`, `<title>` — and would equally preserve `<script>`, `<style>` with expressions, or `<meta http-equiv="refresh">`.

Parsing is regex-based (no DOMParser for envelope — tested). Body edits do not re-scan head.

## Why it matters

Full-page mode targets integrators editing complete HTML documents. When **imported head content is user-supplied** (upload HTML template, scrape web page) and saved output is served as `text/html` same-origin, **head scripts execute on page load** while body content was sanitized — a confusing asymmetric trust model.

This may be intentional (admin controls head, users edit body), but the package exports no README warning, no config to strip head scripts, and no tests documenting the behavior.

## Audit-side suggestions

1. **Document trust model** in package README: head is integrator-trusted; body is sanitizer-trusted.
2. **Optional config** `fullPageHtml.sanitizeHead: true` — run head through DOMPurify with a stricter profile (strip script, iframe, meta refresh).
3. **Tests** asserting `<script>` in head round-trips (document current behavior) so future sanitization is an explicit change.
4. **Integrator hook** `onBeforeHeadPersist(headHtml: string): string` for custom scrub.

## Out of scope

- Regex parser completeness for malformed HTML — separate robustness concern.
- Doctype / html attribute preservation — working as designed.

## Promotion path

Documentation + tests first; optional head sanitization config if product wants user-import safety.
