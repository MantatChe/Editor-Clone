<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/paragraph` — Per-file audit

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`.

## Headline

Density tier: **🟧**. After deep-read: **🟧 — solid foundation; one layering smell**. Paragraph is the universal block, so this package gets used by everything; the post-fixer is the most performance-critical bit in the repo (runs after every model change).

## File-by-file inventory

| File                  | LOC | Purpose                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | --: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`            |   — | Re-export                                                                                                                                                                                                                                                                                                                               |
| `paragraph.ts`        |   — | Umbrella plugin (`requires = [ParagraphEditing]`)                                                                                                                                                                                                                                                                                       |
| `paragraphediting.ts` | 298 | Schema register; **upcast** with `<p>` at high priority + `<div>/<section>/<article>/<aside>/<header>/<footer>/<main>` fallback at lowest priority (only if it has textual content); downcast both editing + data; **massive post-fixer** with 4 invariants                                                                             |
| `paragraphcommand.ts` |  71 | `ParagraphCommand` — insert paragraph at or after current block; `_getValue` returns true when selection is inside a paragraph (drives toggle button isOn)                                                                                                                                                                              |
| `paragraphbutton.ts`  |   — | `ToggleButtonView` factory; bound to command isEnabled + value                                                                                                                                                                                                                                                                          |
| `paragraphicon.ts`    |   — | Inline SVG icon                                                                                                                                                                                                                                                                                                                         |
| `upcasthelpers.ts`    |  25 | `flattenInlineParagraphWrappers` — shared helper for fixing nested-paragraph quirks during upcast. **Used by `table`, `block-quote`, and likely most block-containers**                                                                                                                                                                 |
| `editorwithui.ts`     |  20 | **Layering smell**: `EditorUIHost` interface (just `{ componentFactory }`) + `getEditorUI(editor)` helper. **Other feature packages (undo, table, etc.) consume this** to talk to the UI registry without depending on `@editor-clone/ui` directly. This is here, not in `core`, because at the time of writing core didn't have a UI seam |

## Sub-feature checklist

| Sub-feature                                         | Status | Notes                                                                                                                                                                                    |
| --------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paragraph element + schema entry                    | ✅     | `inheritAllFrom: '$block'`                                                                                                                                                               |
| `<p>` upcast                                        | ✅     | High priority                                                                                                                                                                            |
| Fallback block upcast (`<div>` etc.)                | ✅     | Lowest priority, only if has text; covers half of pasted HTML                                                                                                                            |
| `<p>` downcast (data + editing)                     | ✅     |                                                                                                                                                                                          |
| ParagraphCommand                                    | ✅     |                                                                                                                                                                                          |
| Paragraph toolbar button                            | ✅     |                                                                                                                                                                                          |
| **Post-fixer: wrap stray root child**               | ✅     | Text or non-block element at root → wrap in `<paragraph>`                                                                                                                                |
| **Post-fixer: never-zero-block**                    | ✅     | Empty root → insert paragraph + position selection                                                                                                                                       |
| **Post-fixer: clamp selection on root**             | ✅     | Handles gravity (`isGravityOverridden`); respects "gap cursor between block-objects" exception                                                                                           |
| **Post-fixer: lift illegally nested `<paragraph>`** | ✅     | Hoists children when upcast misnests                                                                                                                                                     |
| **Performance: only inspect _touched_ paragraphs**  | ✅     | `collectTouchedTopLevelParagraphs` consumes `document.getPendingOperations()` rather than scanning the root. Test asserts ≤ 5 inspections for single-char-insert in a 1000-paragraph doc |

## Bonus / non-obvious correctness

- The post-fixer is well-comment-documented with HTML spec references (`grouping-content.html#the-p-element`).
- `markTopLevelParagraph` walks up to root and only takes top-level paragraphs — nested structures are not visited every pass.
- `clampSelectionToBlock` respects `isGravityOverridden` so backward arrow-key gravity still lands the caret on the previous block, not always the next.
- `isRootGapCursorPosition` carves out an exception: a collapsed caret between two block-objects (e.g. two consecutive images) is the legitimate domain of `gap-cursor` — don't clamp it into one of them.
- `wrapStrayRootChild` returns `true` (signals the post-fixer to re-run) after one wrap, so subsequent stray children are picked up on the next iteration.
- `postFixerBlockInspectionCount` test hook + `__resetPostFixerBlockInspectionCount` are intentionally exposed `@internal` for the regression test.

## Real gaps

1. **`editorwithui.ts` lives in the wrong package** — `EditorUIHost` interface is generic enough that it should be in `core` or in a new `core-ui-bridge` micro-package. Cross-cutting layering smell (related to I-004).
2. **Paragraph toolbar button toggle behavior** — when you click "Paragraph" on a selection that's already inside a paragraph, nothing happens. That's defensible UX (block conversion would happen via `heading` toggling off), but no test asserts the no-op.
3. **`hasTextualContent` recurses but only checks `child.type === 'text'`** — children that are inline objects (e.g. `<image>` inline) without text are treated as no-content and wouldn't trigger the fallback `<div>` upcast. May be intentional, but worth a fixture.
4. **No "preserve `dir` / `lang` attributes on `<p>`"** — bidi paragraphs would lose direction info on round-trip. Likely lives in `text-part-language`; verify.
5. **Post-fixer reads `document.getPendingOperations()`** — that API is intra-engine. If engine refactors pending-ops shape, this breaks silently. A type test would catch it.

## Test coverage (~14 cases across 4 files)

- `paragraphediting.test.ts` (9): schema, `<p>` round-trip, never-zero-block, `<div>` fallback, inline wrapper flatten, top-level inline wrap, command insert, non-collapsed root selection preserve, collapsed root caret clamp
- `paragraphbutton.test.ts` (2): factory entry, isOn when selection in paragraph
- `fixtures.test.ts` (1 describe + parametric): round-trips all fixtures in the fixture directory
- `p0-s11-r2-regression.test.ts` (2): performance ≤5 block inspections / 1000 paragraphs, destroy unregisters post-fixer

Coverage gap: the 4 post-fixer invariants are tested mostly transitively. Explicit per-invariant fixture tests would harden the most performance-critical code in the repo.

## Verdict

**🟧 — solid foundation.** The `editorwithui.ts` layering smell is real but small (one interface + one helper). File as part of I-004's ADR scope.
