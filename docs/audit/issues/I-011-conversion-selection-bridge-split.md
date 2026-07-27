<!-- SPDX-License-Identifier: MIT -->

# I-011 · `Conversion` class is 70% DOM↔model selection sync glue

|               |                                                   |
| ------------- | ------------------------------------------------- |
| Severity      | 🏗️ architecture (maintainability + reviewability) |
| Status        | open                                              |
| Discovered by | `docs/audit/per-package/engine-conversion.md`     |
| Affects       | `@editor-clone/engine` (`conversion/conversion.ts`)  |
| Linked spec   | _none yet_                                        |

## Observation

`packages/engine/src/conversion/conversion.ts` is **839 LOC**, the largest single file in the engine layer. The `Conversion` class is documented as "central conversion registry holding three pipeline instances (upcast / dataDowncast / editingDowncast)".

In practice, ~70% of the file is the **DOM ↔ model selection sync subsystem**: `bindModelToView`, `_applyViewSelectionToModel`, `_restoreViewSelectionFromModel`, `_canonicalRootSelectionRange`, plus 10+ private helpers (`_positionReachesRootStart/End`, `_isInlineSelectionWhollyBeforeCaret/AfterCaret`, `_isModelListContainerPosition`, `_textLeafContext`, etc.).

The "conversion" parts proper are:

- `_drainChangeDataQueue` / `_applyChangeDataBatch` / `_ensureEditingBatch` — wiring model `change:data` to the editing downcast (~80 LOC)
- `syncModelRootToView` — full-tree downcast for init/recovery (~60 LOC)
- `for(pipeline)` fluent accessor + `editingView` getter + `destroy()` — boilerplate (~30 LOC)

The selection sync subsystem has its own state (`_syncingSelection`, `_suppressFullBlockDomSync`, `_postMutationSelectionGraceUntil`, `_editingView`) and its own contract (the 6+ empirical bail-out branches with `inputProbe('conversion:domToModel', …)` calls — `skip-equal`, `skip-object-collapse`, `skip-full-root-prefix`, `skip-full-root-collapse`, `skip-full-block`, `skip-post-mutation-artifact`, `skip-artifact-rewind`).

These two responsibilities are conceptually independent. The selection sync subsystem could be its own class (`SelectionBridge`) owned by `Conversion`, and the file size would drop to ~250 LOC for the actual conversion orchestration.

## Why it matters

- **Reviewability**: 839 LOC in one class is too much to hold in head. A new contributor wanting to add a new converter pipeline has to skim 600 LOC of selection sync logic to find the conversion-orchestration parts.
- **Test surface clarity**: `tests/conversion/selection-bridge.test.ts` (23 cases) already tests the selection sync as a logical unit. The implementation should reflect that.
- **Independent evolution**: the selection sync is a fossil record of cross-browser regressions; it'll keep accreting branches. The conversion orchestration is structurally stable. Mixing them slows both.
- **Layering signal**: the selection sync currently knows about `_isModelListContainerPosition` (literal string `'list'`) and `_isCollapsedInlineContentRange` (literal strings `'listItem' | 'paragraph'`). That's a separate concern (I-012) but it would be far easier to detect and address if those checks lived in a focused `SelectionBridge` class.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Extract `SelectionBridge` class** in a new file `conversion/selectionbridge.ts`. Owns:
   - The 4 state fields (`_syncingSelection`, `_suppressFullBlockDomSync`, `_postMutationSelectionGraceUntil`, `_editingView`)
   - `_applyViewSelectionToModel`, `_restoreViewSelectionFromModel`, `_canonicalRootSelectionRange`
   - All `_position*`, `_view*`, `_isInline*`, `_isModel*`, `_textLeafContext`, `_isFullBlockContentRange` helpers
2. **Conversion delegates**: `Conversion` keeps a `private readonly _selectionBridge: SelectionBridge` and forwards `bindModelToView`'s selection-related wiring to it.
3. **`POST_MUTATION_SELECTION_GRACE_MS` stays exported** from `conversion/index.ts` for backward compatibility (it's part of the public API).
4. **Document the 6+ bail-out contract** at the top of the new file. A "this class exists to absorb cross-browser caret-rewind regressions; each bail-out branch corresponds to a regression in `tests/conversion/r2*.test.ts`" header would save the next contributor hours.
5. **Move `inputProbe('conversion:domToModel', …)` tag namespace** to something more specific like `inputProbe('view:selectionBridge:domToModel', …)`. Keeps the diagnostic stream aligned with the new module boundary.

## Out of scope

- Changing the bail-out semantics. This is a pure refactoring issue. Every branch in the current code is presumed correct (each has a corresponding regression test).
- Renaming `Conversion`. It's still the right name for what remains after extraction.
- Tackling I-012 (engine hardcoded feature-element names) in the same change. They're independent.

## Promotion path

Pure refactoring. Most natural home: `specs/phase-<N>/conversion-selection-bridge-split.md`. Could land any time; no user-visible change.
