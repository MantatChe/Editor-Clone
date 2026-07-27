<!-- SPDX-License-Identifier: MIT -->

# Productivity — `find-and-replace` / `show-blocks` / `autoformat` / `special-characters` / `emoji` / `auto-text-transform` / `mention` / `command-palette` / `select-all`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the nine P12 productivity packages. No external product layout, file counts, or implementation strategies were used as inputs.

## Headline

| Package               |  Files |       LOC |  Tests | Auto | Real                                      |
| --------------------- | -----: | --------: | -----: | ---- | ----------------------------------------- |
| `find-and-replace`    |     10 |     1,596 |      7 | 🟥   | **🟧** (cross-block search risk)          |
| `show-blocks`         |      9 |       510 |      3 | 🟥   | **🟧** ↑ (narrow block coverage)          |
| `autoformat`          |      6 |       730 |      7 | 🟥   | 🟧 ✅ (small markdown subset)             |
| `special-characters`  |      8 |       804 |      4 | 🟥   | 🟧 ✅                                     |
| `emoji`               |     11 |     1,442 |      6 | 🟥   | 🟧 (no skin-tone variants)                |
| `auto-text-transform` |      6 |       718 |      9 | 🟥   | **🟧** ↑ (best-tested typing rewriter)    |
| `mention`             |     12 |     1,856 |      7 | 🟥   | **🟧** ↑ (feed + collab; popup placement) |
| `command-palette`     |      8 |     1,866 |      8 | 🟥   | **🟧 leaning 🟩** ↑                       |
| `select-all`          |      3 |       102 |      5 | 🟥   | **🟧** ↑ (complete for single-root)       |
| **TOTAL**             | **73** | **9,624** | **51** |      |                                           |

9,624 LOC with 51 tests = **0.005 tests/LOC** — the thinnest category audited so far. Three packages exceed 1,400 LOC (`find-and-replace`, `emoji`, `mention`, `command-palette`) but none reach the 🟦 logic-dense threshold (needs ≥10 tests). Cross-cutting debt: four packages duplicate the same "text before caret" helper, and two packages (`autoformat`, `auto-text-transform`) both rewrite text on `change:data` with no ordering contract.

## Cross-package pattern: typing-trigger helpers

**`collectTextBeforePosition` is copy-pasted across four productivity packages** (`autoformat`, `mention`, `emoji` — identical 18-line implementations; `auto-text-transform` carries an extended variant with `modelOffsets` for inline-object-safe replacement). **`selectionIsInCodeContext` is duplicated** in `autoformat` and `auto-text-transform` (same block-walk + `code` attribute check). Total duplicated surface: **~120 LOC**. Candidate **I-028**.

**`autoformat` and `auto-text-transform` both listen to `model.change:data`** at default priority, skip when `isComposing`, guard with a private `_applying` flag, and mutate the model inside `enqueueChange`. There is **no shared transformer registry and no documented ordering**. Example hazard: typing `(c)` could be transformed to `©` by auto-text-transform while `**` delimiters are still being evaluated by autoformat on the same tick; em-dash rules (`--- `) compete with block-level `# ` heading triggers when the caret is at block start. Neither plugin coordinates with the other. Candidate **I-029**.

## Per-package deep dive

### `find-and-replace` (1,596 LOC, 7 tests, 🟥/🟧)

**Architecture:** three-layer split — `FindAndReplaceEditing` (state + markers), three commands (`find`, `replace`, `replaceAll`), and `FindAndReplaceFormView` (toolbar panel UI).

**Search engine (`findutils.ts`):** builds a flat character index over the entire `main` root via `Range.createIn(root).getWalker({ singleCharacters: true })`, concatenates all `$text` data into one string, runs `RegExp.matchAll`, maps match indices back to model ranges. Supports literal (default case-insensitive), `matchCase`, `wholeWord` (`\b` wrapping after escape), and `useRegex` (invalid patterns return `null` from `buildSearchPattern`). **Does not insert block-boundary sentinels** — a query can match text that spans adjacent blocks because the walker streams characters across element boundaries without separators.

**Highlighting:** editing-only model markers named `findResult:N` with `affectsData: false` (verified in tests — serialized HTML unchanged). Downcast wraps view ranges in `<mark class="ck-find-result">` via per-marker `onAddMarker`/`onRemoveMarker` handlers registered lazily. Uses `conversion.applyMarkerA11yContract` with `role="mark"`. Marker element map `_markerElements` tracks unwrap on remove.

**Replace flow:** `replaceActive` replaces the active-index match then re-runs `find` with last options (refreshes markers + selection). `replaceAll` collects matches, replaces **bottom-up** (reverse index loop) to preserve offsets, then re-finds.

**UI (`findandreplaceformview.ts`, ~280 LOC):** bespoke fixed-position panel (not `@editor-clone/ui` `DialogView` / `BalloonPanelView` — see I-002). Exposes match count status (`3 of 7`), checkboxes for match case / whole word / regex, Enter-to-find, Escape-to-close. Panel positions relative to toolbar button rect with viewport clamping.

**Commands expose rich state:** `FindCommandValue` carries `matchCount`, `activeIndex`; `find` with `direction: 'next'|'previous'` cycles without re-scanning.

**Gaps:** cross-block false positives (I-031); no scroll-into-view for off-screen active match; search limited to `getRoot('main')`; widget/inline-object text is skipped in index but adjacent text still joins; 7 tests leave `buildSearchPattern` branches mostly un table-driven; UI panel duplicates focus/escape behavior tracked in I-002.

### `show-blocks` (510 LOC, 3 tests, 🟥/🟧)

**Mechanism:** `ShowBlocksController` toggles `SHOW_BLOCKS_ROOT_CLASS` on both the editing view root (`viewDocument.getRoot('main')` class attribute) and the classic editable DOM host (`resolveClassicEditableHost` → `editableElement.classList`). Dual sync keeps CSS pseudo-labels visible regardless of which layer paints the editable surface.

**Styles (`showblocksstyles.ts`):** injects a single `<style id="…">` into `document.head` (idempotent guard). Rules scope `::before` content labels to `.show-blocks-root <selector>` for: `p`, `h1–h6`, `blockquote`, `pre` (plus matching `.editor-*` editing classes). Labels are uppercase, absolutely positioned, `pointer-events: none`.

**Lifecycle:** `ShowBlocksEditing.destroy()` → `controller.destroy()` → if visible, `setVisible(false)` removes class. Verified: toggling does not change `getData()` output.

**Gaps:** label rules omit tables, lists, figures, admonitions, and any custom block registered by other plugins (I-032); 3 tests; no multi-root path; stylesheet is global (one style tag per page, not per editor instance — acceptable for single-editor pages).

### `autoformat` (730 LOC, 7 tests, 🟥/🟧)

**Triggers (all via `change:data` on collapsed selection):**

| Pattern                               | Action                                                              |
| ------------------------------------- | ------------------------------------------------------------------- | -------------- |
| `**text**` or `**text** `             | Apply `bold` attribute, strip delimiters                            |
| `*text*` / `*text* `                  | Apply `italic` (avoids `**` false match via `(^                     | [^*])` prefix) |
| `#{1,6} ` at block start              | Rename block to `headingN` (validated against `readHeadingOptions`) |
| ` ``` ` or ` ```lang ` at block start | Rename to `codeBlock`, set `language` attribute                     |

**Guards:** skips when `_applying`, `isComposing`, non-collapsed selection, or `selectionIsInCodeContext` (code block or inline `code` attribute). Requires target plugins in `requires`: Bold, Italic, Heading, CodeBlock, Paragraph.

**Config:** `autoformat.formats.{bold,italic,heading,codeBlock}` booleans; master `enabled` switch.

**Block apply:** deletes prefix text from block start, `writer.rename` for heading/code transitions — preserves children.

**Gaps:** README roadmap lists broader markdown shortcuts (`>`, lists, strikethrough) — not implemented; `findAutolinkTokenBeforeSpace` from `@editor-clone/link` is not wired here; no integration test with `auto-text-transform` ordering; duplicated `textutils.ts` (I-028).

### `special-characters` (804 LOC, 4 tests, 🟥/🟧)

**Model:** pure insertion — `SpecialCharactersCommand` inserts a Unicode string at caret via `writer.insertText`. No schema extension.

**UI:** `SpecialCharactersDialogView` extends `View` directly — toolbar button opens absolutely-positioned panel with `<select>` category picker + 6-column grid of character buttons. Six default sets in `charactersets.ts` (currency, math, arrows, latin, mathematical, text). Host config can append custom sets.

**Not using** `@editor-clone/ui` `DialogView` — hand-rolled panel with inline styles (same pattern as find-and-replace / emoji toolbar dialogs). Category switch re-renders grid; `insert` event bubbles to command.

**Complete for scope:** insert + categorize + custom sets. 4 tests cover defaults, insert, toolbar registration, custom config.

### `emoji` (1,442 LOC, 6 tests, 🟥/🟧)

**Data:** `@emoji-mart/data` JSON catalog loaded once (`getEmojiCatalog`), **first skin variant only** (`emoji.skins[0]?.native` — no tone picker, no alternate skin serialization). Search by id, name, keywords (`searchEmojis`).

**Commands:** `EmojiCommand` inserts at caret or replaces `:query` range when `replaceFrom`/`replaceTo` supplied.

**Colon trigger (`EmojiEditing`):** mirrors mention architecture — `change:data` → `matchColonEmojiQuery` (`:([a-z0-9_+-]*)$`) → opens contextual `EmojiPickerView` appended to `document.body`. **Caret-relative positioning** via `window.getSelection().getRangeAt(0).getBoundingClientRect()` with fallback to `(20px, 20px)`. Keyboard: ArrowUp/Down, Enter, Escape at high priority.

**Toolbar:** `EmojiDialogView` — searchable grid dialog (separate from contextual picker).

**Gaps:** skin tone sub-feature absent (catalog discards non-default skins); duplicated `textutils.ts` (I-028); contextual + toolbar panels are bespoke DOM (I-002 cluster); 6 tests for 1,442 LOC.

### `auto-text-transform` (718 LOC, 9 tests, 🟥/🟧)

**Rules (`matchers.ts`, priority order):** symbols `(tm)`→™, `(r)`→®, `(c)`→©; fractions `1/2` `1/4` `3/4` (word-boundary guarded); ellipsis `...`→`…`; dashes `--- `→`— `, `-- `→`– `; contextual curly double/single quotes via `shouldOpenQuote` heuristic.

**Model safety (`modeltext.ts`):** extended `collectTextBeforePosition` builds parallel `modelOffsets[]` so replacements survive inline objects (test: "does not delete preceding inline objects when model offsets differ from text length"). `collectReplacementAttributes` preserves formatting from the replaced run. Resets text accumulation when hitting non-text children (mentions/widgets break the suffix chain).

**Guards:** same as autoformat — composing, collapsed, code context, `_applying` flag, per-rule config disable.

**Best test density in batch:** 9 cases including attribute preservation, inline-object edge, code-context skip, config disable, convenience plugin load.

**Gaps:** no ordering with `autoformat` (I-029); duplicated code-context helper (I-028); fraction rules only cover three common fractions.

### `mention` (1,856 LOC, 7 tests, 🟥/🟧)

**Model:** inline object `mention` inheriting `$inlineObject`, single JSON-ish attribute `mention` holding `{id, name, marker, userId?, …}`. Schema allows in `$block`.

**Conversion:** upcast `<span class="editor-mention">` with data attrs; downcast to `<span>` with `contenteditable="false"` in editing pipeline, plain span in data. Label text is `@{name}` or `#{name}`.

**Feed system:** config `feeds[]` with `marker`, static array or async function, `minimumCharacters`, `limit`. `matchMentionQuery` uses Unicode-aware `\p{L}\p{N}` query pattern. Static feeds filtered client-side; async feeds race-safe via `requestId`.

**Contextual UI (`MentionSuggestionsView`):** list with keyboard nav. **Popup host uses hard-coded `position: fixed; top: 3rem; left: 3rem`** — does not anchor to caret (contrast: `EmojiEditing._positionContextual` uses selection rect). I-030.

**Command:** replaces typed `@query` range, inserts mention element, fires `mention:inserted`.

**Collab (`MentionCollaboration`):** optional plugin bridges `@` mentions into `addCommentThread` notifications; `#` tag mentions skipped by default.

**Gaps:** fixed popup placement; no IME-specific handling beyond editor-level `isComposing`; duplicated `textutils.ts`; 7 tests for async feed + collab surface; bespoke panel DOM.

### `command-palette` (1,866 LOC, 8 tests, 🟥/🟧 leaning 🟩)

**Registry (`CommandPaletteRegistry`):** merges three sources — `BUILTIN_COMMAND_PALETTE_ACTIONS` (~30 entries covering formatting, blocks, tables, history), plugin-registered actions, config `actions[]`. Dedup by id; later definitions win.

**Resolution:** maps each action to `editor.commands.get(commandName)` when present; **drops actions whose command is absent** (prevents dead entries). Feature flags (`commandPalette.featureFlags`) can hide groups. Labels run through `translate()` for locale.

**Search scoring (`scoreCommandPaletteAction`):** exact label match +1000, prefix +800, keyword exact +650, substring +320, multi-token AND +220. Disabled commands still listed but scored with +0 vs +8 enabled bonus.

**UI (`CommandPaletteUI`):** Ctrl/Cmd+K opens overlay; refreshes action enabled state on selection/data changes; closes on compose start; Escape restores editable focus. Document-level keydown capture for Ctrl+K. Uses optional `EditorWithEditableUI` shape to resolve editable element — **does not call underscore private engine APIs**.

**Built-ins include:** all basic styles, headings, lists, code block, table ops, selectAll, undo/redo.

**Gaps:** README lists "Slash variant" — not present in this package (no `/` trigger mode); 8 tests but 1,866 LOC; overlay is custom `CommandPaletteView` not shared `DialogView`; no fuzzy edit-distance — substring/prefix only.

### `select-all` (102 LOC, 5 tests, 🟥/🟧)

**Command:** `writer.createRangeIn(root)` on `getRoot('main')` — selects all children of the single editable root. Disabled when root empty.

**Keystrokes:** `Ctrl+A` and `Meta+A` both bound (explicit Meta registration handles Playwright/non-macOS platform quirks noted in source comment).

**Tests:** verify command registration, Ctrl+A / Meta+A / Cmd+A paths, full-root selection content, and that Ctrl+A is not cancelled when command disabled on empty root.

**Gaps:** hardcoded `'main'` root name — no loop over multiple roots; no widget-select-all specialization; no shadow-root awareness. Acceptable while `MultiRootEditor` remains unpackaged; would need extension when that lands.

## Real gaps

1. **`collectTextBeforePosition` / `selectionIsInCodeContext` duplicated 4×** across typing-trigger packages (~120 LOC). **I-028.**
2. **`autoformat` ↔ `auto-text-transform` lack ordering protocol** — independent `change:data` listeners can interact on the same keystroke. **I-029.**
3. **Mention contextual popup fixed at viewport `(3rem, 3rem)`** — emoji in the same repo anchors to selection rect; mention popup can appear far from caret. **I-030.**
4. **`findTextMatches` flattens root text without block boundaries** — cross-paragraph false matches possible; only 7 tests for 1,596 LOC. **I-031.**
5. **`show-blocks` label rules cover only 7 block kinds** — tables, lists, and plugin-registered blocks show no overlay label. **I-032.**
6. **Productivity panels bypass shared UI primitives** — find-and-replace, special-characters, emoji, mention each ship bespoke positioned panels (I-002 already tracks the ui package gap; productivity packages are prime migration targets once `DialogView`/`BalloonPanelView` stabilize).
7. **Emoji skin-tone variants not exposed** — catalog reads `skins[0]` only; README sub-feature unchecked (feature scope, not filed).
8. **Command palette slash mode missing** — only Ctrl/Cmd+K overlay (feature scope per README "Slash variant").
9. **Autoformat markdown subset** — no `>`, `-`, `1.`, `~~` triggers (feature scope).
10. **Autolink helper exported from `link` but not consumed by `autoformat`** (noted in links audit).

## Sub-feature checklist (main audit `Productivity` row)

| Sub-feature                         | Package             | Status | Notes                                     |
| ----------------------------------- | ------------------- | ------ | ----------------------------------------- |
| Find text                           | find-and-replace    | ✅     | Case / whole word / regex                 |
| Replace / Replace all               | find-and-replace    | ✅     | Reverse-order replaceAll                  |
| Find result highlighting            | find-and-replace    | ✅     | Editing-only markers → `<mark>`           |
| Block outline overlay               | show-blocks         | ⚠️     | p, headings, blockquote, pre only (I-032) |
| Markdown bold / italic              | autoformat          | ✅     | `**` / `*`                                |
| Markdown heading / code fence       | autoformat          | ✅     | `#` / ` ``` `                             |
| Markdown blockquote / lists         | autoformat          | ❌     | Not implemented                           |
| Insert special character            | special-characters  | ✅     |                                           |
| Grouped character categories        | special-characters  | ✅     | 6 defaults + custom config                |
| Emoji picker                        | emoji               | ✅     | Toolbar dialog + colon trigger            |
| `:keyword:` colon trigger           | emoji               | ✅     | Caret-anchored popup                      |
| Skin tone selection                 | emoji               | ❌     | Catalog uses first skin only              |
| Smart quotes                        | auto-text-transform | ✅     | Contextual open/close                     |
| Symbol / fraction / dash transforms | auto-text-transform | ✅     | Configurable per rule                     |
| `@` / `#` mention trigger           | mention             | ✅     | Unicode query chars                       |
| Async mention feed                  | mention             | ✅     | Race-safe requestId                       |
| Mention → comment notification      | mention             | ✅     | `MentionCollaboration` opt-in             |
| Cmd+K command palette               | command-palette     | ✅     | Document-level capture                    |
| Fuzzy / ranked search               | command-palette     | ✅     | Prefix / substring scoring                |
| Slash command variant               | command-palette     | ❌     | Not in package                            |
| Select all (Ctrl/Cmd+A)             | select-all          | ✅     | Single `main` root                        |

## Verdict

P12 productivity features are **functionally present** for the classic-editor happy path, with **`command-palette` and `mention` as the deepest implementations** and **`select-all` as the smallest complete slice**. The category's systemic weakness is **typing-trigger duplication and uncoordinated rewrite listeners** (I-028, I-029), plus **thin tests against thick UI code** in find-and-replace and emoji.

**5 new issues filed: I-028 (text helper duplication), I-029 (autoformat/auto-text-transform ordering), I-030 (mention popup placement), I-031 (find cross-block + tests), I-032 (show-blocks block coverage).** Skin tone, slash palette, and extended markdown autoformat are README scope gaps — not defects — and are tracked in the checklist only.
