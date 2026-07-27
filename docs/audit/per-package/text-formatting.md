<!-- SPDX-License-Identifier: MIT -->

# Text formatting — `basic-styles` / `font` / `color` / `highlight` / `remove-format`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the five P1 text-formatting packages.

## Headline

| Package         | Files |   LOC | Tests | Auto | Real                                         |
| --------------- | ----: | ----: | ----: | ---- | -------------------------------------------- |
| `basic-styles`  |    44 | 2,722 |   139 | 🟩   | **🟩** ✅                                    |
| `font`          |    15 |   836 |    13 | 🟧   | 🟧 ✅                                        |
| `color`         |    15 |   983 |    14 | 🟧   | **🟧 leaning 🟩** ↑                          |
| `highlight`     |     5 |   408 |    12 | 🟧   | 🟧 ✅                                        |
| `remove-format` |     6 |   170 |     6 | 🟥   | **🟧** ↑ (by metric thin, by design elegant) |

Common pattern: every package follows a **3-class scaffold** — `<Feature>` (aggregate), `<Feature>Editing` (schema + upcast/downcast + command), `<Feature>UI` (toolbar button). Editing-only plugins are independently importable for headless / framework use.

Architectural backbone of the P1 layer: **the `code` (inline) attribute is exclusive with 11 other inline attributes**. The enforcement spans 4 layers (command refusal, upcast filtering, downcast suppression at `priorities.highest`, and shared helper functions). This pattern propagates correctly across packages — `font`, `color`, and `highlight` all import `getNonCodeTextRanges` / `selectionHasAttributeOnAllNonCodeText` from `basic-styles/code/attributecompat`.

## Per-package deep dive

### `basic-styles` (44 files, 2.7k LOC, 139 tests — 🟩)

7 sub-features (Bold / Italic / Underline / Strikethrough / Code / Subscript / Superscript), each with the same 6-file layout: `<name>.ts` (aggregate) + `<name>editing.ts` + `<name>ui.ts` + `<name>command.ts` + `<name>icon.ts` + `upcasthelpers.ts`.

**Non-obvious correctness:**

- **Downcast priority constants** (`BOLD_ATTR_PRIORITY = 5`, `CODE_ATTR_PRIORITY = 1`, …) control the nesting order of `AttributeElement` wrappers via W3C ascending priority. Comment on `BOLD_ATTR_PRIORITY`: "Lower numbers render closer to the outside of nested inline formatting. `5` places bold outside italic (future `20`) so nesting becomes `<em><strong>…</strong></em>`."
- **Bold upcast accepts three paths**: `<strong>` (HTML LS strong), `<b>` (HTML LS bold), and `<span style="font-weight: …">` with CSS Fonts Level 4-correct numeric/keyword recognition (`bold` / `bolder` / `>= 600`).
- **Code's exclusivity is enforced at four layers**:
  1. `BoldCommand._checkEnabled` calls `selectionHasNonCodeText(selection)` — refuses when only code text is selected.
  2. `BoldCommand.execute` uses `getNonCodeTextRanges` — bold is applied per-text-range, skipping code text.
  3. `CodeEditing._registerStyleSuppression` registers a `priorities.highest` downcast listener on each of `CODE_EXCLUSIVE_ATTRIBUTES = [bold, italic, underline, strikethrough, subscript, superscript, fontFamily, fontSize, fontColor, fontBackgroundColor, highlight]` that consumes the attribute token without producing any view — even if model state goes bad, the DOM never shows bold inside code.
  4. Upcast `applyCodeToChildren` strips exclusive attrs from descendants of `<code>`.
- **Right-to-left selection collapse handling** in `BoldCommand.execute`: collapses to `selection.getLastPosition()` (logical range end) instead of `selection.focus`. A right-to-left drag has focus = range start; collapsing to focus would jump the caret to the beginning of the formatted text on the next keystroke.
- **Schema flag**: every editing plugin calls `schema.setAttributeProperties('<attr>', { isFormatting: true })`. This is the foundation of `remove-format`'s schema-driven design.
- **`flattenInlineParagraphWrappers` (from `paragraph`)** is shared across all upcast helpers — coalesces nested `paragraph`-wrapped fragments that appear when an inline element contains a block.

**Real gaps:**

- **Light per-feature test count**: 139 cases / 19 test files = ~7 tests per file. Each individual sub-feature has fewer regression tests than a single command would deserve.
- **TODO in `BoldCommand`**: `// TODO(P0-S12): iterate schema.getValidRanges(selection, 'bold') once engine ships the API.` — the model `Schema` doesn't expose `getValidRanges(selection, attributeName)` yet, so the command applies to every non-code text range without checking per-element schema rules. Engine API gap.
- **No cross-feature interaction tests**: no test asserts "bold inside italic inside code does the right thing" (currently: bold and italic are stripped via the exclusion layer, but no end-to-end assertion).
- **`isBoldFontWeight` is duplicated** in `basic-styles/bold/upcasthelpers.ts` and again in `color/colorutils.ts` (`applyKnownVisualStyleAttrs`). Same logic, two copies — drift candidate.

### `font` (15 files, 836 LOC, 13 tests — 🟧)

Two sub-features (`FontFamily` + `FontSize`), aggregated via `FontEditing`.

**Non-obvious correctness:**

- **DRY shared scaffolding via `initFontAttributeEditing(plugin, config)`**: takes `{attributeKey, commandName, styleProperty, priority, normalize}` and wires schema/upcast/downcast/command/UI in one call. Both fontFamily and fontSize use it.
- **`FONT_FAMILY_ATTR_PRIORITY = 2`** — sits between code (`1`) and bold (`5`) in nesting order.
- Default config covers 5 family options + size options (likely 4-6 named tiers). Hardcoded defaults are minimal; host overrides via `editor.config.set('font.family.options', […])`.

**Real gaps:**

- **Test density is genuinely thin**: 13 tests for 836 LOC. The two `*Editing` packages each have ~80 LOC and the dropdown view has ~200 LOC; per-file averages of 2-3 tests are light.
- **Font config is config-driven but no schema validation**: a host setting `font.family.options: [{title: 'Bad', model: '<script>alert(1)</script>'}]` will downcast that raw value into a `style="font-family: …"` attribute. Sanitization happens at the DOM-write layer via `view.DowncastWriter`, but there's no explicit normalizer at config-load time.
- **No "what's the current font family" command value test** that confirms the toolbar dropdown reflects the active text.

### `color` (15 files, 983 LOC, 14 tests — **🟧 leaning 🟩**)

Two sub-features (`FontColor` + `FontBackgroundColor`), aggregated via `Color`.

**Non-obvious correctness:**

- **`normalizeCssColor` is the gem** (49 LOC in `colorutils.ts`): hex 3/4/6/8-digit, 28 named colors, `rgb`/`rgba` with int channel validation (0-255) + alpha bounds (0-1), `hsl`/`hsla` with hue (0-360) + percent (0-100) + alpha. Conservative but spec-correct. Rejects anything over 96 chars (DoS guard).
- **Smart style wrapping in `wrapStyleAttribute`**: looks for an existing AttributeElement (`<span style="…">`) with the same style property in the ancestor chain; if found, mutates its style declaration via `replaceStyleProperty` instead of creating a new wrapper. Prevents redundant `<span style="color:red"><span style="background-color:yellow">…</span></span>` pyramids.
- **`findStyleWrapTarget` baseline-shift awareness**: when wrapping `color`, climbs through AttributeElement parents but **stops at `<sub>`/`<sup>`** (baseline-shift containers) and **stops if the parent already has `background-color`** (so color and background-color get separate wrappers and don't fight over the same `style=""`).
- **`applyInlineStyleAttributesToChildren`** reads a `style=""` declaration and parses 7 known properties into model attributes: `font-family` → `fontFamily`, `font-size` → `fontSize`, `color` → `fontColor`, `background-color` → `fontBackgroundColor`, `font-weight` → `bold`, `font-style: italic` → `italic`, `text-decoration: underline|line-through` → `underline`/`strikethrough`. Each gated by `schema.checkAttribute('$text', …)` so missing plugins don't accidentally write attrs.
- **`commonAttributeValueOnNonCodeText`**: returns the common value across all non-code text in selection, or `null` if values differ. Drives the toolbar dropdown's "show 'Red' when all selected text is red" UX.
- **Code-exclusion helpers reused**: `getNonCodeTextRanges`, `selectionHasNonCodeText`, `collapsedSelectionIsInCode`, `textAtCollapsedPosition` — all DRY-copied from `basic-styles/code/attributecompat.ts` (or vice versa).

**Real gaps:**

- **Layering smell — color package secretly upcasts non-color attributes**: `applyInlineStyleAttributesToChildren` writes `bold`/`italic`/`underline`/`strikethrough` into model attrs when present in `style=""`. The natural home for this is `general-html-support`, not `color`. Means a user who imports `Color` alone (no `Bold`) and pastes `<span style="font-weight:bold; color:red">x</span>` gets the right color but also gets a `bold:true` model attr that no plugin can render — silently corrupts the model.
- **`isBoldFontWeight` is duplicated** here and in `basic-styles/bold/upcasthelpers.ts`. Mentioned in basic-styles gaps too.
- **Test density low** (14 tests for 983 LOC = 0.33 ratio). The `normalizeCssColor` covers a lot of regex branches that warrant table-driven testing.

### `highlight` (5 files, 408 LOC, 12 tests — 🟧)

Single feature. Aggregated as `Highlight` (+Editing+UI+Utils).

**Non-obvious correctness:**

- **Reuses `ColorCommand`** from `@editor-clone/color` with a custom highlight-specific normalizer (`normalizeHighlightValue`). Nice cross-package DI — neither command nor command class is duplicated.
- **Config-driven highlight definitions**: `{title, model, className, color, type: 'marker' | 'pen'}` × 7 defaults (yellow/green/pink/blue markers, 3 pens, plus a `type` discriminator). Upcast matches BOTH `<mark>` and `<span>` by either CSS class OR style background-color.
- **Type taxonomy**: `marker` (full background highlight) vs `pen` (text color highlight). The downcast picks `<mark class="…">` for markers, `<span class="… …" style="…">` for pens.
- **Schema flag**: `isFormatting: true` on `highlight` — picked up by `remove-format`.

**Real gaps:**

- **No upcast precedence test**: when both `<mark class="marker-yellow">` and `<span style="background-color:yellow">` could match the same highlight definition, which wins? The `findHighlightByClass ?? findHighlightByStyle` order suggests class wins; not asserted.
- **`type: 'pen'` vs `'marker'` round-trip not separately tested** in isolation — covered indirectly through the default options.

### `remove-format` (6 files, 170 LOC, 6 tests — **🟧** by design)

Schema-driven inline format stripper. **Smallest LOC in the audit but architecturally exemplary.**

**Non-obvious correctness:**

- **Reads `schema.getFormattingAttributes()`** to determine what to remove. **Hardcoded no attribute names anywhere in this package.** Adding a new inline attribute with `isFormatting: true` makes it strippable for free.
- **Removes BOTH range attributes AND selection-attribute** at the end of `execute()`: so after `removeFormat`, typing the next character doesn't inherit a stripped attr.
- **Disabled when selection is collapsed**: `_checkEnabled` returns false for `selection.isCollapsed`. UX: the button is greyed when there's no range to clear.
- **Disabled when no formatting present**: walks selection ranges, checks each text node for any formatting attribute. Returns true only if at least one is set. The button reflects actionability.
- **Caret moves to range end after strip**: `writer.setSelection(selection.getLastPosition())`. Same logical-end-vs-focus reasoning as `BoldCommand`.

**Real gaps:**

- **No test asserts schema-driven design** — adding a hypothetical `customStyle: isFormatting:true` attribute and verifying `removeFormat` strips it would prove the contract.
- **170 LOC / 6 src files** = 28 LOC per file. The 🟥 tier is by metric only; the design is elegant.

## Sub-feature checklist (main audit `Text formatting` row)

| Sub-feature           | Package       | Status | Notes                                                       |
| --------------------- | ------------- | ------ | ----------------------------------------------------------- |
| Bold                  | basic-styles  | ✅     | `<strong>` + `<b>` + `<span style="font-weight">` upcast    |
| Italic                | basic-styles  | ✅     | (assumed parallel structure)                                |
| Underline             | basic-styles  | ✅     |                                                             |
| Strikethrough         | basic-styles  | ✅     |                                                             |
| Code (inline)         | basic-styles  | ✅     | **Exclusive with 11 other inline attrs**                    |
| Subscript             | basic-styles  | ✅     |                                                             |
| Superscript           | basic-styles  | ✅     |                                                             |
| Font family           | font          | ✅     | 5 default options, config-driven                            |
| Font size             | font          | ✅     |                                                             |
| Font color            | color         | ✅     | hex/named/rgb/rgba/hsl/hsla, smart wrapping                 |
| Font background color | color         | ✅     |                                                             |
| Highlight marker      | highlight     | ✅     | `<mark>`                                                    |
| Highlight pen         | highlight     | ✅     | `<span class="…" style="…">`                                |
| Recently-used colors  | color         | ❓     | UI dropdown likely supports it; not inspected in this batch |
| Remove format         | remove-format | ✅     | Schema-driven via `isFormatting: true`                      |

## Real gaps (cross-package)

1. **`isBoldFontWeight` duplicated** in `basic-styles/bold/upcasthelpers.ts` and `color/colorutils.ts`. Drift candidate. **Candidate I-015.**
2. **`color` package secretly upcasts non-color inline visuals** (`bold`, `italic`, `underline`, `strikethrough` from CSS `style=""`). Layering smell: if a host imports `Color` without `Bold`, paste of `<span style="font-weight:bold; color:red">` silently writes `bold:true` model attr that no plugin can render. **Candidate I-016.**
3. **`schema.getValidRanges(selection, attributeName)` API is missing**, blocking proper schema-aware bold/italic apply on ranges where some text doesn't allow the attribute. `// TODO(P0-S12)` in `BoldCommand`. **Candidate I-017** (engine API gap).
4. **No integration test for inline code exclusion across packages** — multi-package interaction test would prove the 4-layer enforcement holds end-to-end.
5. **`font` / `color` / `highlight` tests are light** vs. their LOC. The smart logic (`wrapStyleAttribute`, `findStyleWrapTarget`, `normalizeCssColor` regex branches) warrants table-driven tests.
6. **No remove-format integration test with arbitrary feature-package attributes** — proves the schema-driven design works for plugins not yet built.

## Verdict

P1 layer is **the strongest feature-package layer in the repo audited so far**. `basic-styles` deserves its 🟩, the `code` exclusivity machinery is a real piece of production engineering, and `remove-format` shows the right schema-driven mindset. The remaining 🟧s are quantitative (test count) more than qualitative (correctness).

3 candidate new issues queued: I-015 (duplicated `isBoldFontWeight`), I-016 (color layering smell), I-017 (`schema.getValidRanges` engine API gap).
