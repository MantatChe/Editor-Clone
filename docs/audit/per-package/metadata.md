<!-- SPDX-License-Identifier: MIT -->

# Document metadata — `text-part-language` / `word-count` / `document-title` / `email-helper`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the four P15 document-metadata packages.

## Headline

| Package              |  Files |       LOC |  Tests | Auto | Real                                 |
| -------------------- | -----: | --------: | -----: | ---- | ------------------------------------ |
| `text-part-language` |      9 |       691 |     10 | 🟧   | 🟧 ✅                                |
| `word-count`         |      5 |       388 |     11 | 🟥   | **🟧** ✅ (best test ratio in batch) |
| `document-title`     |      9 |       430 |     12 | 🟥   | 🟧 ✅                                |
| `email-helper`       |      9 |       548 |     10 | 🟧   | 🟧 ✅ (niche export preset)          |
| **TOTAL**            | **32** | **2,057** | **43** |      |                                      |

2,057 LOC with 43 tests ≈ **0.021 tests/LOC** — best ratio among the three P13–P15 batches audited here. All four packages are observer/export utilities rather than heavy model features. Shared pattern: **`change:data` listeners without throttling** (I-036).

## Cross-package pattern: model observers

| Package              | Trigger              | Work per change                    | Throttled? |
| -------------------- | -------------------- | ---------------------------------- | ---------- |
| `word-count`         | `change:data`        | Full root text walk + Intl segment | ❌         |
| `document-title`     | `change:data` (auto) | Walk to first heading only         | ❌         |
| `text-part-language` | command-driven       | No continuous observer             | n/a        |
| `email-helper`       | export / command     | On demand                          | n/a        |

`word-count` and `document-title` (auto mode) both subscribe in `init()` and fire on every model transaction. For a 50k-word document, word-count runs `Intl.Segmenter` over the entire text tree on each keystroke.

## Per-package deep dive

### `text-part-language` (691 LOC, 10 tests, 🟧)

**Model:** Text attributes `textPartLanguage` (BCP-47 tag) and `textPartDirection` (`ltr` / `rtl`) extended on `$text`.

**Config — `readTextPartLanguageOptions`:** Validated list of `{ title, languageCode, textDirection? }` for dropdown UI. Normalization: trim, primary subtag lower + region/script title-case (`fr-ca` → `fr-CA`), reject invalid tags.

**Direction inference — `inferTextPartDirection`:** RTL for known subtags (`ar`, `he`, `fa`, …); defaults `ltr`.

**Upcast:** `<span lang="…" dir="…">` at highest priority; consumes lang+dir; flattens inline wrappers via `@editor-clone/paragraph` helper; applies attrs to child text nodes.

**Downcast:** Attribute-driven — finds or creates wrapping `<span lang dir>` around affected text; coalesces adjacent same-language spans via `findTextPartLanguageAncestor` + `_syncViewAttributes`. Separate data/editing dispatchers (same handler).

**Command — `TextPartLanguageCommand`:** Applies language+direction to selection range or sets pending selection attributes for collapsed caret. Clears attrs when language null.

**UI:** Dropdown listing configured languages; shows current selection language.

**Paste fidelity:** Upcast preserves `lang`/`dir` on spans through the conversion layer. Tests cover round-trip HTML and range application with inferred RTL for Arabic. No dedicated PasteFromOffice integration test in this package (would be cross-package).

**Tests:** Schema, normalization, upcast/downcast round-trip, command on range, dropdown render. Solid for package size.

### `word-count` (388 LOC, 11 tests, 🟥/🟧)

**Smallest source footprint in batch** — 5 source files, surprisingly good test count.

**Counting — `wordcountutils.ts`:**

- `collectWordCountText` walks model tree; inserts synthetic word boundaries between block/inline-object containers (schema-aware via `shouldInsertBoundary`).
- `countWords` uses `Intl.Segmenter` word granularity with `isWordLike`; fallback regex `[\p{L}\p{N}]+(?:[''-][\p{L}\p{N}]+)*`.
- `countCharacters` uses grapheme segmenter; ignores control-only clusters.
- Locale from `editor.locale.contentLanguage`.

**Plugin — `WordCount`:**

- Observable `words` / `characters` properties.
- `listenTo(model, 'change:data', () => this._refresh())` — **no throttle, no dirty flag, no rAF** (I-036).
- `_refresh` compares previous stats; calls `onUpdate` config callback only when changed.
- Optional `WordCountView` status element (`role="status"`, `aria-live="polite"`) mountable via config container or toolbar component factory.

**Tests:** Unit tests for segmenter fallback, boundary insertion, plugin observable updates, view rendering, config callback. Good coverage for 388 LOC.

### `document-title` (430 LOC, 12 tests, 🟥/🟧)

**Role:** Tracks document title metadata; syncs to full-page HTML `<title>` via data processor hook.

**Modes:**

- `auto` — infer title from first heading in document (`inferDocumentTitleFromFirstHeading`).
- `manual` — set via command / config / imported full-page HTML.

**Plugin — `DocumentTitleEditing`:**

- Requires `FullPageHtmlEditing`.
- `DocumentTitleDataProcessor` wraps export/import to read/write `<title>`.
- `listenTo(model, 'change:data', () => this._refreshAutoTitle())` when in auto mode — walks model for first heading each change (I-036).
- Observable `title`; `onUpdate` callback on change.
- `DocumentTitleCommand` for manual set/clear.

**UI — `DocumentTitleUI`:** Input view in toolbar area for manual title editing.

**Utils — `normalizeDocumentTitle`:** trim, collapse whitespace, empty → null.

**Tests:** Utils normalization, editing auto/manual modes, data processor round-trip, UI input binding, command execute. 12 tests — strong for size.

### `email-helper` (548 LOC, 10 tests, 🟧)

**Niche role:** Email-composition preset — not a document content feature. Prepares editor output for HTML-email clients.

**No model schema.** Pure export/command/config layer.

**Config — `createEmailEditorConfig` preset:**

- Sanitized toolbar (`sanitizeEmailToolbarItems`) removing unsupported commands.
- Disables source editing by default.
- Enables inline style export, class stripping, unsupported command disabling, table width baseline.

**Unsupported commands list — `EMAIL_UNSUPPORTED_COMMANDS`:** Explicitly includes page-management + media commands (`insertMediaEmbed`, `documentOutline`, `insertTableOfContents`, `pagination`, `contentMinimap`, `insertFootnote`, `pageBreak`, `htmlEmbed`, source editing, show blocks). Documents cross-feature awareness.

**Command — `EmailHelperCommand`:** Applies table width baseline (`tableWidth: '100%'` default), reports `{ tables, plainOutputTables, layoutTables, widthTables }`.

**Export — `inlineEmailStyles` / `EmailHelperDataProcessor`:** Post-processes exported HTML — inlines table/cell styles for email client compatibility; optional `editor-*` class stripping.

**Editing guards:** `forceDisabled` on unsupported commands when `disableUnsupportedCommands: true`.

**Tests:** Config preset shape, toolbar sanitization, command apply report, inline style output, data processor hook, unsupported command disabling. Appropriate for export utility.

## Real gaps

### Cross-cutting

1. **Unthrottled model observers (I-036):** `word-count` full-tree segment on every change; `document-title` auto-mode heading walk on every change. Neither uses rAF, debounce, or transaction batching.

### `text-part-language`

1. No paste-from-office fidelity test in-package (lang attrs on nested spans may be stripped by office normalizers elsewhere).
2. Downcast creates nested spans if language attrs applied incrementally — coalescing depends on ancestor find; edge case untested.
3. Dropdown only — no keyboard shortcut for language toggle.

### `word-count`

1. Performance: O(document) segmenter pass per keystroke — will jank on large docs.
2. Word boundaries at block edges are heuristic — may disagree with Word/Google Docs counts.
3. No `change:data` throttle despite `_refresh` early-out when stats unchanged (walk still runs).

### `document-title`

1. Auto mode only inspects **first** heading — ignores `<title>` from data until manual override cleared.
2. No integration with `document-outline` panel title or h1 policy from heading package.
3. Unthrottled auto refresh (lighter than word-count but still per-keystroke).

### `email-helper`

1. Inline style pass is regex/DOM-based — complex nested layouts may miss styles.
2. Unsupported command list is static — new plugins won’t auto-exclude.
3. No validation of exported HTML against email client sanitizer rules (expected scope boundary).

## Sub-feature checklist

| Sub-feature                     | Package            | Status | Notes                    |
| ------------------------------- | ------------------ | ------ | ------------------------ |
| Text language attribute on span | text-part-language | ✅     | Model attrs + conversion |
| RTL direction inference         | text-part-language | ✅     | Config + auto            |
| Language dropdown UI            | text-part-language | ✅     |                          |
| Paste lang attr fidelity        | text-part-language | ⚠️     | No in-package paste test |
| Live word count                 | word-count         | ✅     | Intl segmenter           |
| Live character count            | word-count         | ✅     | Grapheme clusters        |
| onUpdate callback               | word-count         | ✅     |                          |
| Throttled recount               | word-count         | ❌     | I-036                    |
| Auto title from first heading   | document-title     | ✅     |                          |
| Manual title command            | document-title     | ✅     |                          |
| Full-page `<title>` sync        | document-title     | ✅     | Data processor           |
| Email toolbar preset            | email-helper       | ✅     |                          |
| Inline table styles on export   | email-helper       | ✅     |                          |
| Disable unsupported commands    | email-helper       | ✅     | Static list              |

## Verdict

- **text-part-language:** **🟧** — Clean text-attribute model with validated BCP-47 normalization and working conversion/command/UI. Best-behaved observer in batch (none — command-driven).
- **word-count:** **🟧** — Impressive counting logic (Segmenter + fallback) in a tiny package with good tests; **performance architecture is the main gap** (I-036).
- **document-title:** **🟧** — Correct auto/manual split with full-page HTML integration; light per-change cost but unthrottled.
- **email-helper:** **🟧** — Focused email export preset with explicit unsupported-command guardrails; appropriately niche, no model schema.

**1 issue filed: I-036 (unthrottled model observers — primary impact on `word-count` and shared with page-management batch).**
