# P13-S04 — Markers as OT-aware

## Clean-room boundary

This slice was implemented from the local operation model and existing clean-room OT matrix only. No the reference editor vendor source or package code was inspected.

## Behaviour shipped

- `Writer.addMarker()` now respects `usingOperation`:
  - `usingOperation: true` creates a `MarkerOperation`, advances document version, records history, and marks the marker as operation-managed.
  - `usingOperation: false` mutates `MarkerCollection` directly, stays out of history, and keeps the marker non-operation-managed.
- `Writer.updateMarker()` and `Writer.removeMarker()` preserve the marker management mode:
  - operation-managed markers emit `MarkerOperation`.
  - direct markers remain direct mutations.
- `MarkerCollection` now projects every existing marker range through each non-marker operation by reusing the Phase 13 transform matrix. This keeps both data markers and direct UI markers live across insert/remove/move/split/merge/rename/root-attribute/noop operation application.
- Marker downcast update diffs are normalized to remove+add events so marker view materialization can relocate when a marker operation changes range.
- Full root downcast exports existing markers after the model tree is materialized:
  - editing downcast sees all markers for initial render/recovery;
  - data downcast exports only `affectsData` markers.
- `ConversionHelpers#markerToData()` now supports data round-trip for exact names and `model:id` prefixes. Export uses zero-width boundary elements:
  - `data-editor-clone-marker="<model>"`
  - `data-editor-clone-marker-name="<actual marker name>"`
  - `data-editor-clone-marker-boundary="start|end"`
- Upcast recognizes these data marker boundaries and creates operation-managed, `affectsData` markers after the full subtree is inserted, so subsequent text insertion during data loading does not incorrectly expand marker ranges.

## Regression coverage

- `packages/engine/tests/model/marker-ot-aware.test.ts`
  - MarkerOperation history participation.
  - direct marker no-history semantics.
  - range transformation through insert/remove/split/merge.
- `packages/engine/tests/controller/marker-data-roundtrip.test.ts`
  - `affectsData` marker export to HTML boundary elements.
  - non-data marker exclusion.
  - import back into operation-managed marker collection.
  - stable second `getData()` output.
