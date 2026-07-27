<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/engine` — conversion layer

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Sibling docs: `engine-model.md`, `engine-model-operation.md`, `engine-controller.md`, (parallel subagent) `engine-view.md`.

## Headline

Conversion scope: **12 files, 3,351 LOC, 93 test cases** across `tests/conversion/`. After deep-read: **🟧 _leaning 🟩_ — sophisticated machinery, but `conversion.ts` alone is 839 LOC and 70% of it is DOM↔model selection sync glue, not actual conversion**. The selection bridge inside `Conversion` has accumulated **6 distinct empirical bail-out branches** that read like a fossil record of cross-browser caret-rewind bugs. Functionally complete and well-tested; structurally a strong candidate for a split.

## File-by-file inventory

| File                    |     LOC | Purpose                                                                                                                                                                                     |
| ----------------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | --------- | -------------------------------------------------------------------------------------------- |
| `index.ts`              |      24 | Re-exports                                                                                                                                                                                  |
| `conversion.ts`         | **839** | The `Conversion` orchestrator class. Owns 3 dispatchers (`upcast` / `dataDowncast` / `editingDowncast`) + `Mapper`. **Most of the file is DOM↔model selection sync**, not conversion proper |
| `downcastdispatcher.ts` |     608 | `DowncastDispatcher` — emits `'insert' / 'remove' / 'attribute' / 'marker' / 'selection'` events; orders inserts by topmost-unbound-ancestor; per-batch consumable ownership                |
| `upcastdispatcher.ts`   |     506 | `UpcastDispatcher` — DFS view→model; **data-marker round-trip** via `data-editor-clone-marker` attribute trio; per-call `_dataMarkerImport` state stack for nested conversions                 |
| `conversionhelpers.ts`  |     477 | Fluent `ConversionHelpers` registry — `.elementToElement()`, `.attributeToAttribute()`, `.attributeToElement()`, `.markerToElement()` per pipeline                                          |
| `mapper.ts`             |     391 | Bidirectional model↔view binding (`WeakMap` pair) + **per-parent offset table cache** to avoid O(siblings) cumulative-offset walks; subtree unbind to prevent leaks                         |
| `downcasthelpers.ts`    |     181 | `DowncastConversionApi`, `createDowncastApi`, `walkRangeAttributeTargets`, `getNodesAtPosition`, `insertViewNodeAtModelPosition`                                                            |
| `upcasthelpers.ts`      |     104 | `UpcastConversionApi`, `createUpcastApi`, `isViewElement`/`isViewText` type guards, `insertUpcastResult`                                                                                    |
| `consumabletypes.ts`    |      69 | `ConsumableType` taxonomy (`name                                                                                                                                                            | attribute:\* | styles:\* | classes:\*`); per-instance `ConsumableStore` — **two consumable instances share zero state** |
| `elementconsumable.ts`  |      58 | Upcast-side ledger wrapping `ConsumableStore`                                                                                                                                               |
| `modelconsumable.ts`    |      57 | Downcast-side ledger wrapping `ConsumableStore`                                                                                                                                             |
| `markera11y.ts`         |      37 | **WAI-ARIA contract for annotation markers** — `role="mark"`, `aria-label`, `aria-live`                                                                                                     |

## Non-obvious correctness

- **Three separate dispatcher instances**, no shared state: `upcast`, `dataDowncast`, `editingDowncast`. So a converter registered on `dataDowncast` does NOT fire during live editing — clean separation between "what HTML do we serialize" and "what does the live editable show".
- **`Mapper._modelChildOffsets` / `_viewChildOffsets` per-parent caches**: position mapping hot path reads from this `WeakMap` instead of doing an O(siblings) cumulative-offset walk on every call. Invalidated on `bindElements` / `bindText` / unbind. Citation: "audit perf P1".
- **`Mapper.unbindModelSubtree`**: recursively unbinds when nodes are removed, so the WeakMap doesn't leak entries indefinitely. Citation: "audit perf P4, arch M5".
- **Per-instance consumable storage** (not module-global) — `ConsumableStore` is a `WeakMap` owned by the `ModelConsumable` instance. Each conversion pass starts with a fresh ledger. Two simultaneous conversions (e.g. data export running during editing) don't fight over shared state.
- **`POST_MUTATION_SELECTION_GRACE_MS = 200`** — empirically tuned constant with measured justification: "Measured at p99 ≈ 130 ms on ubuntu-24.04 GHA runner; 200 ms gives ~50% headroom". After a model mutation, 200 ms grace window drops stale `selectionchange` events from the renderer flush.
- **`_syncingSelection` reentrancy latch**: blocks the DOM→model→view→DOM echo from re-entering the DOM→model handler synchronously. The asynchronous half is killed by equality guards (`_modelSelectionEquals`).
- **`_suppressFullBlockDomSync` + RAF reset** (with `queueMicrotask` fallback for non-browser environments): drops stale "full block selection" events that fire after a renderer mutation but before native caret settles.
- **Re-entrant `change:data` queueing**: if `change:data` fires while another `change:data` is being processed (e.g. a downcast converter triggers model mutation), the new payload is queued FIFO. The outer drain loop processes the queue in order. Citation: "audit arch M9".
- **Pooled `_batchWriter / _batchConsumable / _batchApi`**: reused across editing batches via `_ensureEditingBatch`. Saves allocation on the hot path; consumable is `reset()`-ed between uses.
- **`UpcastDispatcher._dataMarkerImport` stack**: nested upcast calls (e.g. a converter calling `convert()` recursively) push/pop the pending-data-marker state to avoid cross-pollution.
- **`DowncastDispatcher.convertInsert` topmost-unbound-ancestor walk**: when the differ reports child inserts BEFORE the enclosing element insert (e.g. `setData` reports text/image children before paragraph), the converter delegates the child insert to the ancestor's later insert diff. Without this, the ancestor would be inserted into the old view tree and double-removed.
- **`Conversion._canonicalRootSelectionRange`**: detects native "full document selection" (anchored at root, focus inside final text leaf) and rewrites it to a clean `Range.createIn(root)`. Without this, the next insert/delete treats the cross-ancestor range as partial and leaves leading/trailing blocks behind.
- **`Conversion._restoreViewSelectionFromModel`**: when DOM→model sync decides to drop an incoming change (because it looks like a renderer artifact), it actively restores the view selection from the model to prevent native caret drift.
- **Marker a11y contract is enforced at the helper level**: `applyMarkerA11yContract` writes `role="mark"`, `aria-label`, optional `aria-live`. So any feature implementing annotation markers via `markerToElement` should be a11y-correct by construction.

## The selection-sync forest (the hard part)

`Conversion._applyViewSelectionToModel` is **190 LOC and has at least 6 distinct bail-out conditions** before applying a DOM→model selection change:

1. **`skip-equal`** — incoming range matches current model selection → no-op
2. **`skip-object-collapse`** — model has an object selection (e.g. image) and incoming is a collapsed caret without user intent → restore from model
3. **`skip-full-root-prefix`** — model has whole-content selection, view touches root start, but mapped range doesn't cover entire root → restore from model
4. **`skip-full-root-collapse`** — collapsed incoming but model has non-collapsed full-root → restore from model
5. **`skip-full-block`** — `_suppressFullBlockDomSync` window active, model is collapsed, incoming is a full-block-content range → restore from model
6. **`skip-post-mutation-artifact`** — within grace window, looks like a renderer-flush-caused caret rewind → restore from model
7. **`skip-artifact-rewind`** — collapsed selection that moved backward without user intent during/post-mutation → restore from model

Each of these has a corresponding `inputProbe('conversion:domToModel', ...)` call for debug-mode diagnosis. The breakdown:

- These read like an archaeological dig of cross-browser caret-rewind regressions. The "audit arch / perf" citations + the P0-S08-r2 regression test directory confirm these were not designed up-front, they were added one at a time as bugs surfaced.
- Each branch is individually defensible. The cumulative complexity is high enough that **fixing one without understanding the others is risky**.
- `userInitiatedSelection` is a one-shot flag that distinguishes "user pressed arrow key" from "DOM async event" — most of the bail-outs respect it. So intentional user actions can't get suppressed.

## Sub-feature checklist (conversion-related parts of `engine` row)

| Sub-feature                             | Status | Notes                                                                   |
| --------------------------------------- | ------ | ----------------------------------------------------------------------- |
| Upcast (view→model)                     | ✅     | DFS, fluent registration helpers                                        |
| Downcast (model→view), editing pipeline | ✅     | Per-batch consumable; topmost-ancestor reorder                          |
| Downcast (model→view), data pipeline    | ✅     | Separate dispatcher, separate mapper allowed                            |
| Mapper                                  | ✅     | WeakMap pair + offset-table cache + subtree unbind                      |
| Conversion helpers (fluent API)         | ✅     | element↔element, attribute↔attribute, attribute→element, marker→element |
| Consumable                              | ✅     | Per-instance storage; element + model variants                          |
| Selection round-trip (DOM ↔ model)      | ✅     | 6+ empirical bail-outs; well-tested                                     |
| Marker round-trip via data HTML         | ✅     | `data-editor-clone-marker` attribute trio                                  |
| Marker a11y contract                    | ✅     | `role="mark"` + `aria-label` + optional `aria-live`                     |
| Re-entrant `change:data`                | ✅     | FIFO queue (audit arch M9)                                              |

## Real gaps

1. **`Conversion` class is way too big (839 LOC)**. The selection-sync subsystem (`_applyViewSelectionToModel`, `_restoreViewSelectionFromModel`, `_canonicalRootSelectionRange`, the 6+ bail-out helpers) is ~70% of the file and conceptually separate from upcast/downcast dispatching. Should be its own `SelectionBridge` class. Filing as **candidate I-011**.
2. **Engine has hardcoded feature-element names**: `_isModelListContainerPosition` checks `parent.name === 'list'`; `_isCollapsedInlineContentRange` checks `'listItem' | 'paragraph'`. The engine layer should not know that the `list` and `paragraph` feature packages exist. These should be schema queries (`schema.isLimit`, custom marker, or extension point). Filing as **candidate I-012**.
3. **`POST_MUTATION_SELECTION_GRACE_MS = 200` is a magic number** with empirical justification. If rendering performance regresses (e.g. SSR-then-hydrate paths), this could become wrong. A budget-based or RAF-based settle-detection would be more robust.
4. **`requestAnimationFrame`/`queueMicrotask` fallback path is not tested** — when RAF is unavailable (headless / Node), the `_suppressFullBlockDomSync` flag is cleared via microtask, which is a much shorter window. Worth a test asserting both paths behave correctly.
5. **`_selectionConverterRegistered` is set once and never reset**. If you call `bindModelToView` twice with different model documents, the second one's selection converter is still wired against the first registration. The unit test for "rebind to different model" is missing.
6. **The 6+ bail-out branches in selection sync have no high-level rationale doc**. The inline comments explain individual decisions but there's no top-of-file "here's the contract we're trying to maintain" overview. A new contributor would need to spelunk through the regression test directory to understand why each branch exists.
7. **`Mapper.toViewPosition` throws `RangeError` on missing binding**, but callers (e.g. selection converter) wrap in `try {} catch {}` and swallow. Either the throw should be a return-null pattern, or callers should declare which roots are expected unmapped.
8. **`Mapper.countSubtreeBindings` is test-only** but not marked `@internal` and exposed publicly. Type-checked production code can call it. Either mark `@internal` formally or rename `_countSubtreeBindings`.
9. **No "conversion-converter priority order" test**: `converterPriority` is a config option on each helper, but the test corpus doesn't seem to assert "higher-priority converter wins when both register for the same view element". Looking at the test names: `conversion.test.ts (21)` is the broad happy path, `r2-regression.test.ts (27)` and `r2.1-regression.test.ts (15)` are the empirical fix bundles, `selection-bridge.test.ts (23)` is the selection sync. None of those names suggest priority-order tests.

## Test coverage (93 cases in `tests/conversion/`)

- `conversion.test.ts` (21) — happy paths for upcast/downcast/mapper round-trip
- `r2-regression.test.ts` (27) — the largest test file; "r2" matches the round-2 review citations in source (`P0-S08 r2`, etc.). Empirical bug-fix bundle.
- `r2.1-regression.test.ts` (15) — follow-up regression bundle
- `selection-bridge.test.ts` (23) — exercises the 6+ bail-out branches in `_applyViewSelectionToModel`
- `consumable.test.ts` (7) — per-instance storage isolation, `consume/test/revert/clear` semantics

**Gap**: priority-order tests, mapper rebind scenarios, marker data-attribute round-trip in isolation (probably exists in upper-layer marker tests).

## Verdict

**🟧 leaning 🟩 — functionally dense, architecturally compacted**. The selection-sync subsystem deserves to be extracted into its own module with explicit contract documentation. The 6+ empirical bail-out branches are battle-scarred but real; new contributors should be warned not to remove any without consulting the corresponding regression test.

Two candidate new issues surfaced — will file alongside the next batch (after the parallel subagent returns and we close out the engine layer).
