<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/undo` — Per-file audit

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`.

## Headline

Density tier: **🟧**. After deep-read: **🟧 leaning 🟩 — small but unusually carefully designed for OT compatibility**. This is one of the few places in the repo with a cited academic reference (Sun et al., CSCW 1998).

## File-by-file inventory

| File             | LOC | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | --: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`       |   — | Re-export                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `undo.ts`        |  11 | Umbrella plugin: requires `UndoEditing + UndoUI`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `undoediting.ts` | 192 | Two stacks (`_undoStack` / `_redoStack`); serializes **inverse ops at push time** (Option C in the source comment) so undo doesn't have to re-query `model.History` after version drift from earlier undo steps; **undoGroup coalescing** in `_pushUndoBatch`; `_isUndoRedo` guard prevents the undo itself from creating a new undo entry; selection snapshots restored on undo and redo; `model.history.markOperationsAsUndone(fromVersion, toVersion)` keeps the History flagged for OT branch tracking; non-undoable batches (`isUndoable === false`) clear both stacks; commands `undo` + `redo`; keystrokes `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` |
| `undocommand.ts` |  25 | Thin wrapper around `UndoEditing.undo()`; `_checkEnabled = canUndo()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `redocommand.ts` |  25 | Mirror for redo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `undoui.ts`      |  60 | Two toolbar buttons with localized labels, tooltips, keystroke hints; bound to command `isEnabled`; IME-composition guard on execute                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `undoicons.ts`   |   — | Inline SVG icons (clean-room)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## Sub-feature checklist

| Sub-feature                             | Status | Notes                                                                                                                                                             |
| --------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Undo command                            | ✅     |                                                                                                                                                                   |
| Redo command                            | ✅     |                                                                                                                                                                   |
| Batch grouping (typing → one undo step) | ✅     | Via `undoGroup` field on `ChangeDataPayload`; consecutive matching groups merge in `_pushUndoBatch`                                                               |
| Keystroke bindings                      | ✅     | Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z                                                                                                                                    |
| Selection snapshot restore              | ✅     | Both before-state on undo and after-state on redo                                                                                                                 |
| Graceful stale snapshot                 | ✅     | If a `SerializedSelection` can't be deserialized after an unusual external mutation, the operation still succeeds; comment in source explains this is intentional |
| Stack clear on non-undoable batch       | ✅     | `payload.isUndoable === false` (typically `setData`)                                                                                                              |
| OT branch flagging                      | ✅     | `markOperationsAsUndone(from, to)` — preserves Sun et al.'s undo invariant in History                                                                             |

## Bonus / non-obvious correctness

- **Option C choice** (serialize inverse ops at push time, not on demand) is explicitly documented. The alternative — replay forward then invert — would break after multiple undo/redo cycles because the History gets reordered. The comment in source cites the CSCW '98 paper.
- **`_isUndoRedo` flag** wraps the body of `undo()` and `redo()` so the very ops applied by undo don't themselves trigger the listener that creates new undo batches.
- **Selection-attribute restore** clears all current selection attrs and re-applies the snapshot's — handles the bold-was-set-pending-but-typing-undone case.
- **Try/catch around `inverseSerialized` construction**: a batch whose ops don't implement `getReversed()` (e.g. internal `setData` via `DocumentFragment`) is silently skipped rather than throwing.

## Real gaps

1. **No undo stack size limit** — long sessions accumulate without bound. ReferenceEditor has a configurable limit; this package doesn't.
2. **No "undo this comment" / per-feature granular undo** — only whole-batch undo.
3. **No squash heuristic for very-fine-grained ops** — if a batch has 50 individual char-insert ops (e.g. paste-as-text), each is restored individually on undo. Performance OK because they're all in one batch, but the redo stack entries get fat.
4. **`UndoCommand` is independent of `editor.execute`** — but `UndoCommand.execute()` doesn't itself check `editor.editing.view.isComposing`; the UI button does. If a programmatic caller invokes `editor.execute('undo')` mid-IME, undo will fire. The `editor.execute` central guard catches it via `CompositionGuardError`, so this is correct, but worth noting that the protection comes from `core.Editor.execute`, not `UndoCommand`.

## Test coverage (8 cases)

Excellent for the size:

- Single undo reverts last batch
- Undo→redo restores content
- Selection snapshots restored on both directions
- IME-style insert batch undo
- Three typed batches drain stack
- **`undoGroup` coalescing** explicitly asserted
- Non-undoable `setData` clears stack
- **Transform-style concurrent edit** — tests that OT branch tracking via `markOperationsAsUndone` doesn't corrupt the undo stack

Gap: no test for `_restoreSelection`'s "stale snapshot graceful skip" path.

## Verdict

**🟧 leaning 🟩.** Possibly the most architecturally mature small package in the repo. Stack-size limit is the only meaningful gap; file as a follow-up in I-006.
