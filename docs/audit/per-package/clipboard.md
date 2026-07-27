<!-- SPDX-License-Identifier: MIT -->

# Clipboard — `clipboard` / `paste-from-office`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the two P7 clipboard packages. Findings use only intra-repo source, tests, specs references in comments, and ADRs. No external product layouts or decomposition were consulted.

## Headline

| Package             |  Files |     LOC |  Tests | Auto | Real                                                               |
| ------------------- | -----: | ------: | -----: | ---- | ------------------------------------------------------------------ |
| `clipboard`         |     15 |     616 |     16 | 🟧   | **🟧** ✅ (DOMPurify gate; sanitization tests thin — I-025)        |
| `paste-from-office` |     17 |     368 |     14 | 🟧   | **🟧** ✅ (Word/GDocs list normalization; no Excel/table fixtures) |
| **TOTAL**           | **32** | **984** | **30** |      |                                                                    |

Clipboard is the **security choke point** for untrusted HTML entering the model: every paste and external drop flows through `sanitizeClipboardHtml` before `editor.data.insertHtml`. `@editor-clone/paste-from-office` hooks in **after** sanitization via config callbacks — correct layering. Test count (30 combined) looks healthy on paper, but **direct negative coverage of the allowlist/sanitizer is essentially one `<script>` strip case**; most tests exercise happy-path fixtures.

## Per-package deep dive

### `clipboard` (616 LOC, 16 tests, 🟧)

**Plugin composition** (`clipboard.ts:8-10`): aggregates `ClipboardPipeline`, `DragDropPipeline`, and `PasteMarkdownEditing`.

**Paste pipeline** (`clipboardpipeline.ts:18-52`):

1. IME guard — defers to browser when `view.isComposing` (`clipboardpipeline.ts:34-36`).
2. HTML path — `readClipboardHtml` → `prepareImportedHtml` → `editor.data.insertHtml` (`clipboardpipeline.ts:38-43`).
3. Plain-text fallback — size check via `dataprocessor.assertStringSizeWithinLimit` (`clipboardpipeline.ts:49-50`, `clipboardpipeline.ts:71-81`) then `insertTextAtSelection`.

Config defaults mirror `dataprocessor.DEFAULT_DATA_INPUT_LIMITS.maxInputBytes` for both HTML and plain text (`clipboardpipeline.ts:22-26`).

**Sanitization** (`sanitizeclipboardhtml.ts:12-42`):

- Wraps input in `<div data-editor-clone-wrapper="true">` so DOMPurify has a single root.
- Uses frozen `purifyConfig` with explicit tag/attr allowlists from `htmlpasteallowlist.ts`.
- `ALLOW_DATA_ATTR: false` — blocks `data-*` injection vectors.
- Size guard before parse (`sanitizeclipboardhtml.ts:17-20`).

**Allowlist** (`htmlpasteallowlist.ts:4-61`):

- Tags include structural blocks, inline formatting, tables, `figure`/`figcaption`, `img`, and form-ish `label`/`input` (for task-list paste paths).
- Attributes include `href`, `target`, `rel`, `style`, `src`, `alt`, table attrs. **`style` is permitted** — relies on DOMPurify's CSS sanitizer rather than a custom filter.

**Import hook chain** (`prepareimportedhtml.ts:7-26`):

- Sanitize first, then optional `prepareOfficeHtml` / `prepareGoogleDocsHtml` config callbacks.
- `@editor-clone/paste-from-office` registers both without modifying clipboard internals — clean extension point.

**Copy / cut** (`clipboardpipeline.ts:55-111`):

- Serializes selection to **plain text only** — no HTML or image payload on copy. Intentionally simple; rich clipboard export is not implemented.

**Drag and drop** (`dragdroppipeline.ts:13-113`):

- `dragover` → `allowDrop` sets dropEffect (`dragdroputils.ts:21-26`).
- Image file drop delegates to `uploadImage` when command enabled (`dragdroppipeline.ts:81-89`) — same MIME prefix gate as `@editor-clone/image`.
- Internal text move removes source ranges then inserts at drop selection (`dragdroppipeline.ts:92-101`).
- External HTML drop routes through `prepareImportedHtml` (`dragdroppipeline.ts:104-110`) — **sanitized same as paste**.

**Markdown paste** (`pastemarkdownediting.ts`, `parsemarkdownpaste.ts`): detects plain-text markdown, converts to HTML, then re-enters the HTML path. Task-list normalizer in `normalizemarkdowntasklistshtml.ts`.

**Security notes:**

- Untrusted HTML never reaches the conversion layer unsanitized — good.
- `img` + `src` in allowlist means sanitized paste can insert images; **`src` validation then happens in `@editor-clone/image`'s `normalizeImageSource`** during upcast, not in clipboard.
- No dedicated tests for `href="javascript:…"`, event-handler attrs, or `style` expression vectors at the sanitizer layer (I-025).
- Clipboard does **not** duplicate dataprocessor parsing — it pre-filters HTML then delegates to `DataController.insertHtml`, which runs the normal upcast pipeline (I-010 covers dataprocessor test debt separately).

**Tests:** 16 cases across 4 files — fixture corpus for inline HTML paste (`htmlpaste.test.ts`), drag-drop external fixture + internal move (`dragdroppipeline.test.ts`), markdown paths (`pastemarkdown.test.ts`), pipeline wiring (`clipboardpipeline.test.ts`). Script-strip test exists (`htmlpaste.test.ts:63-67`).

### `paste-from-office` (368 LOC, 14 tests, 🟧)

**Integration** (`pastefromofficeediting.ts:15-23`): patches `clipboard.prepareOfficeHtml` and `clipboard.prepareGoogleDocsHtml` on init. Detection is cheap regex signature matching before running normalizers.

**Office detection** (`detectofficehtml.ts:3-15`): Word/Excel signatures — `xmlns:o`, `MsoNormal`, `mso-list:`, `ProgId:Word.Document`, `ProgId:Excel.Sheet`.

**Office normalizer chain** (`normalizeofficehtml.ts:11-19`):

| Step | Module                             | Purpose                                                          |
| ---- | ---------------------------------- | ---------------------------------------------------------------- |
| 1    | `stripConditionalComments`         | Remove `<!--[if mso …]>` blocks                                  |
| 2    | `stripOfficeParagraphPlaceholders` | Drop `<o:p>` noise                                               |
| 3    | `stripVmlBlocks`                   | Strip `v:`, `o:`, `w:` namespaced tags (`stripvmlblocks.ts:3-8`) |
| 4    | `flattenMsoSpans`                  | Unwrap redundant MSO spans                                       |
| 5    | `reconstructMsoLists`              | Rebuild `<ol>`/`<ul>` from `mso-list` paragraphs                 |
| 6    | `stripMsoStyles`                   | Remove `mso-*` CSS declarations, keep real styles                |

**Google Docs chain** (`normalizegoogledocshtml.ts`): fragment comment strip, GUID removal, fake-bold unwrap, span flatten — mirrored structure to Office chain.

**VML handling:** regex tag strip only (`stripvmlblocks.ts:3`) — removes tags but does not decode embedded binary image data from VML shapes. Office-pasted images may be lost unless already referenced as `<img>` after sanitization. Product limitation unless a dedicated binary extractor is added.

**Excel:** detected (`detectofficehtml.ts:7`) but **no Excel-specific normalizer** or fixture tests — Excel HTML likely passes through generic Office strip steps only.

**Tests:** 14 cases — per-normalizer unit tests plus end-to-end paste integration for Word list fixture (`pastefromoffice.test.ts:102-119`) and Google Docs bulleted list (`pastefromgdocs.test.ts:90-107`). Good coverage for list reconstruction; no Word table, Excel sheet, or embedded-image fixtures.

## Real gaps

### `clipboard`

1. **Sanitizer negative tests dangerously thin** — 616 LOC of paste security code, one `<script>` integration test. No table-driven unit tests on `sanitizeClipboardHtml` for allowlist edge cases (I-025).
2. **`style` attribute allowed** (`htmlpasteallowlist.ts:50`) — behavior depends entirely on DOMPurify version/config; unverified against `expression()`, `-moz-binding`, or `url(javascript:…)` vectors in this repo's test suite.
3. **Copy/cut exports plain text only** — pasting into Word loses structure; feature scope unless rich copy is planned.
4. **Internal drag HTML is editor-generated** (`dragdroppipeline.ts:68`) — escaped plain text wrapped in `<p>`; not re-sanitized on internal drop path (low risk — trusted source).
5. **`input` in allowlist** — supports checkbox task lists; disabled/checked attrs allowed. Ensure future upcast doesn't execute scripts (type attr limited to allowed set — verify in tests).

### `paste-from-office`

1. **Excel path detected but not specialized** — `ProgId:Excel.Sheet` triggers normalization chain designed for Word lists, not spreadsheet cell merge semantics.
2. **VML strip is tag-only** — embedded Office images inside VML shapes won't become model images.
3. **No table-paste fixtures** — Word/Excel table HTML normalization untested despite README roadmap mention.
4. **Hook ordering fixed** — Office runs before Google Docs (`prepareimportedhtml.ts:22-25`); dual-signed HTML (unlikely) would only get Office pass.
5. **Normalizers operate on strings post-DOMPurify** — safe from script injection but can still produce malformed HTML that upcast drops silently; no corpus for partial-failure telemetry.

## Sub-feature checklist (main audit `Clipboard hardening` row)

| Sub-feature                   | Package           | Status | Notes                                      |
| ----------------------------- | ----------------- | ------ | ------------------------------------------ |
| Cut / copy / paste pipeline   | clipboard         | ✅     | View listeners + DataController insert     |
| Plain-text fallback           | clipboard         | ✅     | With byte limit guard                      |
| HTML sanitization (allowlist) | clipboard         | ✅     | DOMPurify + explicit tags/attrs            |
| Paste size limits             | clipboard         | ✅     | Shared dataprocessor limits                |
| External drop → import        | clipboard         | ✅     | Same sanitize path as paste                |
| Internal text drag-move       | clipboard         | ✅     | Range remove + insert                      |
| Image file drop → upload      | clipboard         | ⚠️     | Requires `@editor-clone/image` upload command |
| Markdown plain-text paste     | clipboard         | ✅     | GFM-ish detection + conversion             |
| Word docs normalization       | paste-from-office | ✅     | List reconstruction fixture proven         |
| Google Docs normalization     | paste-from-office | ✅     | Bulleted list fixture proven               |
| Excel table normalization     | paste-from-office | ❌     | Detected only; no specialized normalizer   |
| VML / embedded Office images  | paste-from-office | ❌     | Tags stripped; no image extraction         |
| Paste from Markdown (package) | —                 | ❌     | Lives inside `@editor-clone/clipboard`        |
| Drag handle toolbar           | —                 | ❌     | Not packaged                               |

## Verdict

- `clipboard`: **🟧** — architecture is sound: sanitize-then-upcast, hook-based Office/GDocs extension, shared size limits, drop reuses paste path. DOMPurify wrapper is the right primitive. **The gap is test depth on the security boundary** — comparable risk profile to `@editor-clone/link` URL sanitization but with fewer dedicated negative cases. I-025 logged.
- `paste-from-office`: **🟧** — list normalization for Word and Google Docs is well-tested and modular. VML/Excel/image embedding gaps are **feature scope** for this slice, not implementation bugs — won't file as defects. Worth noting for P24 prioritization that Excel/table paste remains unproven in fixtures.

**1 new candidate issue: I-025 (clipboard sanitization tests).** Excel/VML/image embedding absence is roadmap scope — not filed.
