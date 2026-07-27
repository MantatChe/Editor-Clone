<!-- SPDX-License-Identifier: MIT -->

# Technical writing — `math` / `diagram`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the two P21 technical-writing packages.

## Headline

| Package   |  Files |       LOC |  Tests | Auto | Real                                        |
| --------- | -----: | --------: | -----: | ---- | ------------------------------------------- |
| `math`    |      9 |     1,480 |      6 | 🟦   | **🟧** (KaTeX widget; thin XSS tests)       |
| `diagram` |      9 |     1,888 |      7 | 🟦   | **🟧 leaning 🟩** ↑ (sanitize layer strong) |
| **TOTAL** | **18** | **3,368** | **13** |      |                                             |

3,368 LOC with 13 tests — the security-sensitive preview paths in both packages deserve more table-driven negative cases than the happy-path integration tests currently provide.

## Per-package deep dive

### `math` (1,480 LOC, 6 tests, 🟦 → 🟧)

**Model:**

- `mathInline` — inline object on `$block` with `source` attribute (TeX string).
- `mathBlock` — `$blockObject` with same attribute.

**Rendering:** KaTeX via `katex.renderToString` in `renderMathPreview`:

| Option         | Value             | Rationale                                 |
| -------------- | ----------------- | ----------------------------------------- |
| `throwOnError` | `true`            | Invalid TeX → error preview               |
| `strict`       | `'warn'`          | LaTeX compatibility warnings              |
| `trust`        | `false`           | Disables `\href`, `\includegraphics` etc. |
| `output`       | `'htmlAndMathml'` | Accessible MathML alongside HTML          |

**Source normalization:** Strips control chars, caps at 5,000 chars, preserves meaningful TeX whitespace (only outer trim).

**Conversion:**

- Upcast: `<span data-editor-clone-math="inline|block" data-editor-clone-math-source="…">` — display mode inferred from marker attribute or `editor-math-inline/block` class fallback.
- Downcast: semantic HTML with data attributes on data pipeline; editing pipeline wraps in widget (`toWidget`) with preview `RawElement` built via `DOMParser` over KaTeX HTML string.
- Error state: `editor-math_error` class + `data-editor-clone-math-error` attribute; still shows escaped source in preview.

**Command:** `math` inserts/updates/converts inline ↔ block at selection. Dialog UI (`MathDialogView`) exposes textarea + display mode select.

**Markdown I/O:** Round-trip with `MarkdownGfm` for `$…$` inline and `$$…$$` block delimiters — tested.

**IME / inline edit:** Formulas are widgets — no in-place TeX editing while composing. Users edit via dialog command. Correct for widget model; no IME conflict during inline typing.

**Dependencies:** `katex` npm package (bundled). No MathJax path.

**Real gaps:**

1. **6 tests for KaTeX + DOMParser preview path** — no table-driven XSS/regression cases for malicious TeX edge cases (`\htmlClass`, unicode escapes, nested HTML in error preview). **I-053**.
2. **`createPreviewRawElement` parses KaTeX HTML through `DOMParser`** — relies on KaTeX's `trust: false` contract; a KaTeX upgrade could widen output without CI catching it.
3. **No live edit preview** — dialog-only source editing; acceptable product scope.

### `diagram` (1,888 LOC, 7 tests, 🟦 → 🟧 leaning 🟩)

**Model:** Single block object `diagram` with `language` + `source` attributes.

**Languages:** Config lists `mermaid`, `graphviz`, `plantuml`, `sequence`, `flowchart` — normalized to `/^[a-z0-9][a-z0-9_.+-]*$/`. Default `mermaid`.

**Rendering architecture:** **Host-injected, not bundled.**

| Mode            | Behavior                                                                |
| --------------- | ----------------------------------------------------------------------- |
| No renderer     | Fallback HTML panel: "Diagram preview renderer not configured" + source |
| Custom renderer | `(input) => string \| Node \| DiagramRenderResult`                      |
| Data output     | Always `<pre data-diagram-language="…">source</pre>` — no SVG in data   |

**Security layer (`diagramutils.ts`) — strongest in this batch:**

- `FORBIDDEN_PREVIEW_TAGS`: script, style, iframe, object, embed, form, base, link, meta.
- Strips `on*` event attributes and `javascript:` / `data:text/html` URL attrs on href/src/srcdoc/data/xlink:href.
- SVG path: parses with `DOMParser` `image/svg+xml`, sanitizes element tree, re-serializes with `XMLSerializer`.
- HTML fallback: `<template>` innerHTML + walk, or regex strip when DOM unavailable.
- Source capped at 50,000 chars; language at 48 chars.

**Editing downcast:** Split UI — source pane (label + `<pre><code>`) + preview pane. Preview uses `RawElement` with either sanitized DOM node clone or parsed HTML wrapper.

**Command:** insert/update at selection; language + source params.

**Tests:** Explicit negative cases — `<script>`, `onclick` on SVG, `javascript:` href — all verified stripped. Renderer injectable in tests.

**Real gaps:**

1. **No default client renderer** — integrator must supply Mermaid/PlantUML/etc. Fallback is honest but means out-of-box preview is source-only. Product scope, not a defect.
2. **Server-side render not addressed** — package is client-only; server rendering is host concern.
3. **7 tests still thin** for 1,888 LOC — conversion edge cases (nested `<pre>` inside diagram, language mismatch on upcast) untested. Not filing — sanitize tests are the high-value coverage present.

## Real gaps

### `math`

1. KaTeX integration tested only on happy path + one invalid-TeX case. No exhaustive negative suite for trust/security regressions. **I-053**.
2. Preview DOM insertion path (`DOMParser` → `RawElement._domValue`) untested against hostile KaTeX output shapes.

### `diagram`

1. Sanitize layer is genuinely good — best-tested security surface in P20–P22 batch.
2. Missing bundled renderer is intentional; document in host integration guides (outside audit scope).

## Sub-feature checklist

| Sub-feature                  | Package | Status | Notes                                    |
| ---------------------------- | ------- | ------ | ---------------------------------------- |
| Inline TeX formula           | math    | ✅     | `mathInline` + `$…$` Markdown            |
| Block TeX formula            | math    | ✅     | `mathBlock` + `$$…$$` Markdown           |
| KaTeX preview                | math    | ✅     | `trust: false`                           |
| MathML output                | math    | ✅     | `output: 'htmlAndMathml'`                |
| TeX source dialog            | math    | ✅     | toolbar component                        |
| Inline ↔ block convert       | math    | ✅     | via command display param                |
| Mermaid / Graphviz / etc.    | diagram | ⚠️     | language ids only; render is host-owned  |
| Injectable diagram renderer  | diagram | ✅     | config `diagram.renderer`                |
| SVG preview sanitization     | diagram | ✅     | tag + attr strip                         |
| HTML preview sanitization    | diagram | ✅     | template walk + regex fallback           |
| Safe data fallback (`<pre>`) | diagram | ✅     | no executable preview in serialized data |
| Server-side diagram render   | diagram | ❌     | not in package scope                     |

## Verdict

- **`math`**: **🟧** — solid KaTeX wiring with correct `trust: false` defaults, but preview DOM insertion and TeX negative cases are under-tested relative to the XSS surface. **I-053 filed.**
- **`diagram`**: **🟧 leaning 🟩** — exemplary sanitize layer with explicit regression tests; host must supply renderer. No issue filed — gaps are integration/docs scope, not defects.
