<!-- SPDX-License-Identifier: MIT -->

# HTML / Markdown I/O — `general-html-support` / `html-embed` / `html-comment` / `source-editing` / `full-page-html` / `markdown-gfm`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the six P11 HTML/Markdown I/O packages. Metrics sourced from `packages/*/src`, `packages/*/tests`, and `docs/audit/spec-vs-implementation.md`.

## Headline

| Package                |  Files |       LOC |  Tests | Auto | Real                                                         |
| ---------------------- | -----: | --------: | -----: | ---- | ------------------------------------------------------------ |
| `general-html-support` |      8 |       198 |      4 | 🟥   | **🟧** ↑ (element gate only; config fields hollow)           |
| `html-embed`           |      9 |       472 |      5 | 🟥   | **🚨** (command path bypasses ingest sanitizer)              |
| `html-comment`         |      5 |       176 |      3 | 🟥   | **🟧** ↑ (comment breakout via `-->` in body)                |
| `source-editing`       |     19 |       761 |      9 | 🟥   | **🟧** ↑ (relies on dataprocessor; thin XSS tests)           |
| `full-page-html`       |      8 |       214 |      9 | 🟥   | **🟧** ↑ (head envelope unsanitized by design)               |
| `markdown-gfm`         |      7 |       581 |     13 | 🟥   | **🟧** ↑ (marked ingest OK; serializer skips link hardening) |
| **TOTAL**              | **56** | **2,402** | **43** |      |                                                              |

2,402 LOC across the highest-risk I/O layer in the monorepo, with **43 tests (0.018 tests/LOC)**. Every package shares the engine `HtmlDataProcessor` ingest sanitizer (DOMPurify + `_stripForbiddenNodes`), but three packages (`html-embed`, `general-html-support` data egress, `full-page-html` head envelope) emit or store HTML that **never passes through attribute-level GHS rules** or **re-sanitization on egress** — by design in some cases, by accident in others.

## Per-package deep dive

### `general-html-support` (198 LOC, 4 tests, 🟧)

**Role:** Preserve unknown-but-configured HTML elements through model round-trip as block objects (`htmlObject` / `htmlContent` attribute holding outerHTML).

**Config surface (`ghsconfig.ts`):**

```ts
export interface GhsAllowRule {
  name: string;
  attributes?: readonly string[];
  classes?: readonly string[];
  styles?: Readonly<Record<string, string | true>>;
}
```

**What actually runs:** `isGhsElementAllowed(viewName, config)` checks only `rule.name` against `allow` / `disallow` lists. **`attributes`, `classes`, and `styles` on `GhsAllowRule` are never read anywhere in the package.** Upcast (`ghsconversion.ts:12-24`) serializes the entire view subtree via `serializeViewElementOuterHtml(element)` with no per-attribute filtering. Data downcast (`registerGhsDataDowncast`) and editing downcast (`registerGhsEditingDowncast`) rebuild a `RawElement` from the stored outerHTML string via `createRawViewElementFromHtml` — again, no config-driven attribute gate.

**Ingest path:** `setData()` → `HtmlDataProcessor.toView()` (DOMPurify) → view tree → GHS upcast captures allowed element names. Event handlers and `javascript:` URLs are stripped by the dataprocessor before GHS ever sees the element. **The GHS config is not the sanitizer; DOMPurify is.**

**Egress path:** `getData()` serializes stored outerHTML verbatim. `HtmlDataProcessor.toData()` explicitly does **not** re-sanitize (documented in `dataprocessor.ts` and `htmldataprocessor.ts:92`). Stored `htmlContent` is trusted as engine-controlled once in the model.

**Editing view:** `contenteditable="false"` + `class="editor-ghs-object"` on the raw DOM clone — prevents in-editor mutation but does not affect stored data HTML.

**Security assessment:** The hollow `attributes` / `classes` / `styles` config fields are the primary defect. Integrators reading the public API and spec checklist ("Allow attributes, Allow styles, Allow classes") may configure a fine-grained allowlist believing it is enforced. It is not. Defense currently depends entirely on dataprocessor defaults (I-010 notes dataprocessor has zero direct unit tests). **I-063 filed.**

**Tests:** 4 cases — deny-all default, allowed `<section>` round-trip, disallow downgrade to paragraph, native paragraph unaffected. Zero tests for attribute filtering (because none exists), event-handler preservation, or `style` injection.

---

### `html-embed` (472 LOC, 5 tests, 🚨)

**Role:** Block widget storing arbitrary embed markup in `htmlContent`, with editing preview in a sandboxed iframe.

**Model:** `htmlEmbed` block object, same `htmlContent` attribute name as GHS (shared constant from `@editor-clone/general-html-support` exports).

**Two insertion paths — asymmetric security:**

| Path                                                  | Sanitizer                                                            |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| `setData()` / paste                                   | `HtmlDataProcessor.toView()` → DOMPurify → upcast captures outerHTML |
| `InsertHtmlEmbedCommand.execute()` / dialog `execute` | **None** — `normalizeHtmlEmbedContent` only trims non-empty check    |

`InsertHtmlEmbedCommand` (`inserthtmlembedcommand.ts:14-32`) writes `options.html` directly to `HTML_CONTENT_ATTRIBUTE`. The dialog (`htmlembeddialogview.ts:111-118`) validates non-empty only.

**Preview vs data:**

- **Editing downcast** (`embedconversion.ts:77-98`): wraps content in `<iframe sandbox="" srcdoc="…">` where `srcdoc = sanitizeHtmlEmbedPreview(html)`.
- **`sanitizeHtmlEmbedPreview`** (`embedutils.ts:12-14`): **regex strips `<script…></script>` only.** Does not strip `onerror`, `onload`, `<svg onload>`, `javascript:` URLs in `<a href>`, `<meta refresh>`, etc.
- **Data downcast** (`createDataHtmlEmbedView`): `createRawViewElementFromHtml(html)` — **full unsanitized markup** emitted in `getData()`.

Even the iframe preview is incomplete: `sandbox=""` blocks script execution in modern browsers, but `srcdoc` can still contain active content vectors in some configurations; the data output is the real stored-XSS surface when embed HTML is rendered outside the editor chrome.

**Dependency on GHS helpers:** Imports `createRawViewElementFromHtml` and `serializeViewElementOuterHtml` from `@editor-clone/general-html-support` — reuses the same RawElement DOM-clone path with no additional scrub.

**Tests:** 1 test for script-strip in preview; 4 integration round-trips with benign fixtures. **No test that command-inserted hostile markup is stripped on `getData()`. I-064 filed (critical).**

---

### `html-comment` (176 LOC, 3 tests, 🟧)

**Role:** Preserve `<!-- … -->` through DOMParser ingest via placeholder spans (`data-editor-clone-html-comment` URI-encoded body).

**Pipeline:**

1. `HtmlCommentEditing.afterInit()` calls `HtmlDataProcessor.enableCommentPreservation(true)`.
2. `encodeHtmlComments()` (`htmlcommentutils.ts:21-26`) replaces comments with `<span data-editor-clone-html-comment="…">` before DOMPurify.
3. Upcast on `span` with placeholder attr → `htmlComment` inline object.
4. Data downcast → `editor-html-comment` empty element → `HtmlWriter` emits `formatHtmlComment(body)`.

**Conditional comments:** `isConditionalHtmlComment()` strips IE `<!--[if …]>` bodies on encode — tested.

**Comment-injection surface:** `formatHtmlComment(comment)` returns `` `<!--${comment}-->` `` with **no escaping of `-->` sequences inside the body**. A comment body of `--><img src=x onerror=alert(1)><!--` becomes valid HTML markup after the premature comment close. `decodeHtmlCommentAttribute` uses bare `decodeURIComponent` with no charset or sequence validation.

**Ingest mitigation:** Bodies arrive through DOMPurify after placeholder encoding; newly constructed comments via model API (if any) or hostile round-tripped data could exploit the serializer. **I-068 filed.**

**Tests:** 3 cases — inline paragraph round-trip, IE conditional strip, processor-wrapper compatibility with `FullPageHtml`. No hostile `-->` body test.

---

### `source-editing` (761 LOC, 9 tests, 🟧)

**Two products in one package:**

1. **Plain `SourceEditing`** — swaps classic editable for `<textarea>` (`sourcetextareaview.ts`), applies on exit via `editor.setData(textarea.value)` (`sourceeditingcontroller.ts:63-64`).
2. **`EnhancedSourceEditing`** — CodeMirror modal; `_apply()` runs `validateHtmlSource()` then `setData()` (`enhancedsourceeditingcontroller.ts:67-74`).

**Plain mode security model:** Whole-document replacement through the standard data pipeline. `setData()` → `HtmlDataProcessor.toView()` → DOMPurify. **Bypasses per-feature upcast** but **not** the dataprocessor sanitizer. User pasting `<script>alert(1)</script>` into textarea and toggling back should strip scripts on apply.

**Enhanced validation (`validatehtmlsource.ts`):**

```ts
if (/<script\b/i.test(trimmed)) {
  return { valid: false, message: 'Script tags are not allowed in source editing.' };
}
```

Only `<script>` is blocked pre-apply. `<img onerror=…>`, `<svg onload=…>`, `javascript:` hrefs pass validation and rely on DOMPurify downstream. Asymmetric with plain mode (which has no pre-check at all).

**UI:** Plain textarea — IME-friendly, no contenteditable during source edit. Enhanced uses CodeMirror host (`codemirrorhost.ts`).

**Config mutex:** `assertSourceEditingConfigCompatible` rejects enabling both modes — tested.

**Tests:** 9 total — round-trip fixtures, textarea apply, enhanced script rejection. **Zero negative XSS cases for plain mode apply** (contrast `I-025` clipboard, `I-022` link). **I-065 filed.**

---

### `full-page-html` (214 LOC, 9 tests, 🟧)

**Role:** Wrap `HtmlDataProcessor` to preserve `<!DOCTYPE>`, `<html>` attributes, `<head>…</head>`, and `<body>` attributes while editing only body inner HTML.

**Parsing (`parsefullpagehtml.ts`):** Regex-based split — **explicitly does not use DOMParser** for the envelope (test asserts zero `DOMParser` calls). Extracts `headHtml` as a raw substring.

**Sanitization split:**

| Region           | Sanitizer on ingest                              |
| ---------------- | ------------------------------------------------ |
| `<head>…</head>` | **None** — stored verbatim in `FullPageSnapshot` |
| Body inner HTML  | `HtmlDataProcessor.toView()` → DOMPurify         |

**Reassembly (`serializefullpagehtml.ts`):** Concatenates doctype + `<html>` + `<head>${headHtml}</head>` + `<body>${bodyHtml}</body>`. Head may contain `<script>`, `<style>`, `<link>`, `<meta http-equiv="refresh">` — all round-trip unchanged.

**Trust model:** Appropriate for integrators building full HTML documents who control head content. **Dangerous if imported head HTML is user-supplied** and the saved document is served as `text/html` on the same origin. No integrator-facing warning in package; tests celebrate `<link rel="stylesheet">` preservation, not head script behavior. **I-067 filed (architecture / trust-boundary).**

**Tests:** 9 — strongest test density in this batch (0.66 test:src). Covers doctype, viewport meta, minimal envelope, fragment fallback.

---

### `markdown-gfm` (581 LOC, 13 tests, 🟧)

**Role:** Replace data processor with `MarkdownDataProcessor` — `marked` (GFM) on ingest, custom `htmlToMarkdown` on egress.

**Ingest chain:**

```
markdown → renderMarkdownMath → renderMarkdownAdmonitionFences → marked.parse → normalizeMarkdownTaskListsHtml → HtmlDataProcessor.toView (DOMPurify)
```

Custom pre-processors emit semantic HTML for math (`data-editor-clone-math-*`), admonitions (`<aside class="admonition-…">`), and GFM task lists (`todo-list` class). Title text in admonitions passes through `escapeHtml()`.

**Egress chain:**

```
view → HtmlDataProcessor.toData (HTML) → htmlToMarkdown
```

**Link handling gap:** `serializeInlineNode` for `<a>` (`htmltomarkdown.ts:245-248`) reads `element.getAttribute('href')` and emits `[text](href)` **without** `@editor-clone/link`'s `normalizeLinkHref`. Ingest is protected by DOMPurify after `marked` generates `<a href="javascript:…">`. Egress can re-leak any `href` that survived into the HTML intermediate (e.g., from another feature's downcast or a dataprocessor regression).

**Code blocks:** Fenced code serialized as literal text inside ` ``` ` — no execution path. Math blocks serialize from `data-editor-clone-math-source` attribute (escaped on ingest).

**Cross-feature tests:** TodoList, CodeBlock, Table, Admonition round-trips when plugins loaded. `assertPasteMarkdownConfigCompatible` mutex with PasteMarkdown — tested.

**Tests:** 13 — good functional coverage, **zero security-negative cases** for link URLs, raw HTML in markdown, or hostile fenced code. **I-066 filed.**

## Real gaps

### `general-html-support`

1. **`GhsAllowRule.attributes/classes/styles` are dead config** — spec checklist lists them as sub-features; code ignores them. **I-063.**
2. **4 tests / 198 LOC** — no table-driven cases for disallow precedence, nested allowed elements, or interaction with source-editing re-ingest.
3. **Shares `htmlContent` attribute name with `html-embed`** — potential confusion; no collision guard in schema.

### `html-embed`

1. **Command/dialog insert bypasses DOMPurify** — stored XSS in `getData()` output. **I-064 (critical).**
2. **`sanitizeHtmlEmbedPreview` is script-tag-only** — preview `srcdoc` and data output both under-protected.
3. **5 tests** — one sanitize case; no hostile insert via command.

### `html-comment`

1. **`formatHtmlComment` does not escape `-->`** — comment breakout into live markup. **I-068.**
2. **3 tests** — no breakout, no overlong comment, no URI-malformed placeholder tests.

### `source-editing`

1. **Plain mode: zero XSS negative tests** on textarea apply despite whole-document `setData()` path.
2. **Enhanced `validateHtmlSource` is script-tag-only** — false sense of safety; other vectors delegated to dataprocessor without tests proving it. **I-065.**
3. **761 LOC across 19 files** — plain + enhanced duplication; no shared validation module.

### `full-page-html`

1. **Head envelope never sanitized** — intentional but undocumented trust boundary. **I-067.**
2. **Regex parsing** — malformed HTML edge cases (unclosed head, nested html) untested for security impact.

### `markdown-gfm`

1. **`htmlToMarkdown` link href not hardened** — bypasses `normalizeLinkHref`. **I-066.**
2. **marked output trust** — single DOMPurify gate; no test asserting `javascript:` markdown links are rejected end-to-end.
3. **Lossy serializer** — many HTML elements fall through to `serializeInlineChildren` / plain text; feature scope, not filed.

## Sub-feature checklist (main audit HTML/MD I/O row)

| Sub-feature                      | Package              | Status | Notes                                               |
| -------------------------------- | -------------------- | ------ | --------------------------------------------------- |
| Allow unknown elements (GHS)     | general-html-support | ✅     | Element name gate via `allow` / `disallow`          |
| Allow attributes (GHS config)    | general-html-support | ❌     | Config field exists; **never enforced** (I-063)     |
| Allow classes (GHS config)       | general-html-support | ❌     | Same                                                |
| Allow styles (GHS config)        | general-html-support | ❌     | Same                                                |
| Disallow rules (GHS)             | general-html-support | ✅     | Tested downgrade to paragraph                       |
| Raw HTML embed widget            | html-embed           | ✅     | Insert + update command                             |
| Embed preview render             | html-embed           | ⚠️     | Sandboxed iframe; script-only scrub                 |
| Embed data output sanitization   | html-embed           | ❌     | Command path bypasses DOMPurify (I-064)             |
| Preserve HTML comments           | html-comment         | ✅     | Placeholder encode/decode                           |
| Strip IE conditional comments    | html-comment         | ✅     | Default on                                          |
| Comment body safe serialization  | html-comment         | ❌     | `-->` breakout (I-068)                              |
| Toggle raw HTML view (textarea)  | source-editing       | ✅     | Classic editor integration                          |
| Enhanced source modal            | source-editing       | ✅     | CodeMirror + apply                                  |
| Source apply sanitization        | source-editing       | ⚠️     | Relies on dataprocessor; untested negatives (I-065) |
| `<html>` / `<head>` round trip   | full-page-html       | ✅     | Regex envelope split                                |
| Doctype preserve                 | full-page-html       | ✅     | Tested                                              |
| Head content sanitization        | full-page-html       | ❌     | By design; trust boundary (I-067)                   |
| Markdown in / Markdown out       | markdown-gfm         | ✅     | `MarkdownDataProcessor`                             |
| GFM tables / strike / task lists | markdown-gfm         | ✅     | With Table / TodoList plugins                       |
| Fenced admonitions / math        | markdown-gfm         | ✅     | Pre-marked custom syntax                            |
| Link URL hardening on MD egress  | markdown-gfm         | ❌     | Raw `href` in serializer (I-066)                    |

## Verdict

- **`general-html-support`:** **🟧** — Element-level preservation works; **attribute/class/style allowlist is API fiction**. Security depends on dataprocessor, not GHS config. I-063.
- **`html-embed`:** **🚨** — **Most severe finding in this batch**: command insert writes unsanitized HTML to model and `getData()`. Preview sandbox mitigates in-editor execution only. I-064.
- **`html-comment`:** **🟧** — Core round-trip solid; **`formatHtmlComment` breakout** is a real serializer defect. I-068.
- **`source-editing`:** **🟧** — Correct architecture (textarea → `setData()` → DOMPurify), but **security behavior unproven in CI**. Enhanced validation oversells safety. I-065.
- **`full-page-html`:** **🟧** — Feature-complete for envelope preservation; **head is an intentional unsanitized trust zone** needing explicit integrator docs. I-067.
- **`markdown-gfm`:** **🟧** — Rich GFM extensions with decent functional tests; **link egress and XSS negatives missing**. I-066.

**6 issues filed: I-063 through I-068.**
