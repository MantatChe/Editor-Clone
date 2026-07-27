<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/typing` — Per-file audit

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`.

## Headline

Density tier: **🟧** (1,237 src LOC, 33 tests, test:src 0.79). After deep-read: **🟧 leaning 🟩 — this is one of the most carefully engineered packages in the repo**. Inline attribute inheritance and grapheme-aware deletion are both done right. The audit's 🟧 tag is fair only because the surface is small (3 source files); per-line implementation depth is high.

## File-by-file inventory

| File             |  LOC | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------- | ---: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`       |   10 | Public exports                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `typing.ts`      |  252 | `Typing` plugin: subscribes to view `beforeinput` / `input` (fallback) / `compositionend`; branches on `inputType` (`insertText` / `insertReplacementText` / `insertFromPaste` / `deleteContentBackward` / `deleteContentForward` / composition variants); IME composition guard; **macOS double-space autocorrect normalization**; `_suppressNextInput` flag avoids double-processing                                                                          |
| `insertutils.ts` | ~570 | `getInsertionAttributes` with **6+ inheritance branches** for inline-attribute continuity: collapsed selection attrs → textNode interior → junction between formatted+plain → caret at end of block after formatted run → caret after formatted wrapper element → trailing whitespace decisions. `insertTextAtSelection` handles range-replacement, no-fragment-on-no-attr-change, drift-clamp, prepend-at-0; `findSelectedObject` for block-object replacement |
| `deleteutils.ts` | ~280 | `deleteSelectionContent` walks ranges **before mutating** to avoid offset-shift skipping siblings (e.g. select-all over `paragraph → table → image → paragraph`); cuts text into spans then deletes elements top-down; canonicalizes "covers entire root" ranges. `deleteGraphemeBackward` / `deleteGraphemeForward` use `Intl.Segmenter` for grapheme-cluster deletion (so flag emoji or family emoji vanish in one Backspace)                                 |

## Sub-feature checklist (Typing row in main audit)

| Sub-feature                                          | Status      | Notes                                                                                                                                    |
| ---------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `beforeinput` dispatch                               | ✅          | All 5 main inputTypes handled                                                                                                            |
| IME composition commit                               | ✅          | `compositionend` commits with inherited trailing attributes                                                                              |
| IME composition duplicate guard                      | ✅          | Drops `insertCompositionText` / `deleteCompositionText` while composing                                                                  |
| Range-replacement on insert                          | ✅          | `insertTextAtSelection` replaces non-collapsed selection first                                                                           |
| Grapheme-aware backward delete                       | ✅          | `Intl.Segmenter` + fallback path                                                                                                         |
| Grapheme-aware forward delete                        | ✅          | Same                                                                                                                                     |
| Selection-attribute inheritance                      | ✅          | Real, with 6 distinct branches in `getInsertionAttributes`                                                                               |
| Block-object replacement on Backspace                | ✅          | `findSelectedObject` → remove + position-before                                                                                          |
| Block boundary deletion                              | ✅ (mostly) | "Backspace at start of paragraph merges into previous" tested; "merge across heterogeneous blocks" no-op tested                          |
| Paste pipeline coordination                          | ✅          | `insertFromPaste` swallowed so `ClipboardPipeline` owns the insertion                                                                    |
| **macOS autocorrect-off double-space normalization** | ✅          | Bonus — checks editable's `autocorrect="off"` and the `getTargetRanges` shape to decide whether `. ` should be re-inserted as just `' '` |
| Decoration / autoformat shortcuts                    | ❌          | Not in this package; lives in `autoformat`                                                                                               |

## Bonus / non-obvious correctness

- `_handleInputFallback` exists for browsers / IME paths where `beforeinput` doesn't fire — typing-package degrades gracefully instead of dropping characters.
- `_suppressNextInput` flag is set whenever `beforeinput` was successfully handled; the subsequent `input` event is then ignored so the model isn't double-mutated.
- `deleteSelectionContent` **drains the range walker into a Map<Text, cuts[]> + Element[] before any mutation**. This is correctness-critical: doing it during iteration would skip siblings as offsets shift. Comment in the source explicitly documents this.
- `canonicalizeFullRootRange` recognizes "this range covers the entire root" and replaces it with `Range.createIn(root)` — clean path for select-all-then-type-character.
- `getInsertionAttributes` handles the edge case of "caret sits after `<strong>bold</strong>|` followed by a space" — continues bold, but suppresses inheritance if the very next character is collapsible whitespace.
- `_normalizeAutocorrectOffInsert` is uniquely macOS — when Safari/Webkit auto-replaces `"  "` with `". "` even though `autocorrect="off"`, this catches the `getTargetRanges()[0]` shape (single space replacement) and reverts to a plain space insert. Real-world IME bug fix.

## Real gaps

1. **Word-level delete (Ctrl/Alt+Backspace)** is not in this package. Lives in `enter` / `delete-word` style command set elsewhere — verify in those packages.
2. **Undo grouping for typing** — typing should batch consecutive insertions into one undo step; the package doesn't manage undo boundaries directly, deferring to `undo` package's batch mechanism. Worth a cross-package test.
3. **`getInsertionAttributes` has no test for "inline-object caret behavior"** — what happens when the caret sits between two `<mention>` inline objects? Not asserted.
4. **`debug.isInputProbesEnabled()` gates** — diagnostic logging is intermixed with the dispatch code. Fine, but means the package has a runtime dep on `engine.debug`.
5. **No fallback for browsers without `Intl.Segmenter`** beyond the simple `null` check — `deleteGraphemeBackward` would then fall through to whatever the non-segmenter code path does (likely codepoint-by-codepoint). Should verify the fallback explicitly handles surrogate pairs.

## Test coverage (33 cases)

- `insertutils.test.ts` (22): the heaviest test file in the package; covers every inheritance branch (collapsed-attrs, textNode-interior, junction, terminal-formatted-run, formatted-wrapper, autocorrect-off, plain-insert vs inheritTrailing, range-replacement, drift-clamp, prepend-at-0, multi-block-replacement, mixed-selection)
- `typing.test.ts` (7): beforeinput insertText, select-all replace, bold inheritance, IME commit, no-op at offset 0, range-delete, grapheme delete
- `schema-invariants.test.ts` (4): backspace edge cases, $root-level insert redirection, paragraph merge across heterogeneous blocks

Coverage gap: forward-delete (deleteContentForward) at block boundary has only one implicit case; no test for Delete-key spanning a table cell.

## Verdict

**🟧 leaning 🟩.** No P24 hardening slice needed for the typing path itself. One follow-up worth filing: a cross-package "undo grouping for typing" test — would need `undo` + `typing` + `paragraph` together.
