# ENGINE-DEBT — `p0-smoke:1539` superscript selection bridge

Date: 2026-06-12  
Status: **CLOSED** (`conversion.ts` — allow inline selections wholly before/after caret on a different text leaf during post-mutation grace)  
Tracking: Gate 7 — `apps/e2e/tests/p0-smoke.spec.ts` (~L1548), test title _Bold can be applied to the first text node after creating a following superscript run_

---

## Symptom

On Linux headless CI, the smoke test intermittently failed when it tried to **Bold the first character (`H`) after applying superscript to the following run (`2`)** in `<p>H2O</p>`.

Observed failure modes:

1. **`expect.poll` band-aid (removed):** waited for `model.selection.getFirstPosition().offset === 0` but received **`2`** — the poll did not stabilize the test; it encoded the wrong assumption about where the caret landed.
2. **Native click path:** re-selecting via `p.firstChild` + DOM `Range(0,1)` after superscript split did not reliably produce a model range on `"H"` before the Bold toolbar click. Bold sometimes never applied to `H`, or the assertion saw the wrong HTML.

Local macOS runs often passed; Ubuntu CI was where flakiness showed up.

---

## Test intent (unchanged)

Starting from `<p>H2O</p>`:

1. Native-select `"2"` (offsets 1–2 in the paragraph text).
2. Toolbar **Superscript** → model/view split into `H` + superscript `2` + `O`.
3. Move caret to `"H"` (model range `0–1` on the paragraph).
4. Toolbar **Bold** → expected data: `<p><strong>H</strong><sup>2</sup>O</p>`.

This is a realistic **cross-attribute** sequence (superscript split, then bold on preceding plain text).

---

## What we shipped (workaround only)

**Not a fix.** The smoke test bypasses the flaky native re-selection path:

```ts
// After Superscript click — programmatic model selection + forceRender, then Bold.
writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 1)));
editor.editing.forceRender();
```

CI is green with this workaround. **Product behaviour for real users clicking/dragging the caret after an inline split is still wrong intermittently.**

---

## Root cause (fixed 2026-06-12)

After an **inline attribute split**, the post-mutation selection grace window (`_postMutationSelectionGraceUntil`, `POST_MUTATION_SELECTION_GRACE_MS` = 200 ms after `change:data`) treated **backward collapsed DOM caret** without `userInitiatedSelection` as a stale renderer artifact and called `_restoreViewSelectionFromModel`, snapping the model caret back to the post-superscript position (offset **2** instead of **0** on `"H"`).

Expanded ranges wholly before the caret were already exempt (P1-S05). Collapsed carets on earlier inline runs were not — that gap caused `p0-smoke:1539` flakiness and blocked Bold on `"H"`. The symmetric case (wholly **after** caret on a **later** text leaf, e.g. caret after superscript `"2"` then native click on `"O"`) hit the same discriminator and needed the same exemption.

**Fix:** `Conversion._applyViewSelectionToModel` — during grace, apply (do not rewind) inline selections mapped **wholly before or after** the current model caret on a **different model text leaf** (`_isInlineSelectionWhollyBeforeCaret`, `_isInlineSelectionWhollyAfterCaret`, `_incomingSelectionTargetsDifferentTextLeaf`). Same-leaf stale artifacts and keyboard navigation (`KeyObserver` → `userInitiatedSelection`) are unchanged.

Regression: `tests/regression/superscript-native-selection.test.ts`, `tests/regression/selection-grace-inline-matrix.test.ts` (4-combination matrix + keyboard path), `tests/regression/selection-grace-inline.property.test.ts`, `packages/engine/tests/conversion/selection-bridge.test.ts`.

**Related debts (same grace machinery, not reopened):**

| Item                                | Relationship                                                                |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `selection-artifact-rewind.test.ts` | Same-leaf stale rewind during grace — still **rejected** (matrix cases 3–4) |
| P0-S12 first keystroke eaten        | Different bug (selection reset at offset 0 on focus) — not this root cause  |
| IME post-composition caret          | Composing guard (`viewDocument.isComposing`) — separate path                |

---

## Related

- Gate 5a monkey counterexamples: `docs/prompts/PROMPT-MANUAL.md` Gate 5a failure protocol (real bugs, never `.skip`).
- Superscript command / mutual exclusion: `packages/basic-styles/src/superscript/superscriptcommand.ts`, `specs/phase-1/subscript-superscript.md`.
- Post-mutation selection grace: `Conversion.bindModelToView` (`_postMutationSelectionGraceUntil`).
