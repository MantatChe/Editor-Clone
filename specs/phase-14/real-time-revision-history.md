# P14-S04 — Real-time revision history

## Clean-room boundary

This slice was implemented from the local Phase 14 plan plus the repository's own core editor, data, command, observable, and UI APIs. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added `@editor-clone/revision-history` under `packages/revision-history`.
- Added named revision commands:
  - `saveRevision` stores the current editor data with a user-facing name;
  - `compareRevisions` computes a deterministic diff between any two stored revisions;
  - `restoreRevision` restores a stored revision through the editor's `setData()` pipeline.
- Added automatic revision capture via `revisionHistory.autoSave`:
  - configurable `enabled`, `changesThreshold`, `intervalMs`, and `namePrefix`;
  - threshold saves happen synchronously after enough content changes;
  - interval saves debounce edits and skip duplicate snapshots.
- Added `RevisionHistoryRepository` as the revision source of truth:
  - stores revision id, name, data, author, timestamps, automatic flag, and reason;
  - exposes immutable snapshots for initial-state hydration and integrator syncing;
  - exposes current diff state for UI hosts.
- Added deterministic diff utilities:
  - tokenizes serialized editor data into tags, entities, words, whitespace, and punctuation;
  - merges adjacent equal/insert/delete runs;
  - reports added/deleted/unchanged character counts.
- Added `RevisionHistoryView` and `RevisionHistoryUI`:
  - registers reusable `revisionHistory` component;
  - optionally mounts into `revisionHistory.container`;
  - supports manual named revision creation, compare-with-previous, restore, and rendered diff output;
  - uses DOM text APIs rather than HTML injection.
- Added dependency-rule allow entry for `@editor-clone/revision-history` importing `@editor-clone/utils`, `@editor-clone/core`, `@editor-clone/ui`, and `@editor-clone/paragraph`.

## Regression coverage

- `packages/revision-history/tests/revisionhistory.test.ts`
  - proves named manual revisions snapshot current data and notify integrators;
  - proves configurable automatic revisions capture after a change threshold;
  - proves diffing any two revisions reports insertion/deletion operations and renders safely in the sidebar;
  - proves restoring a revision applies the stored data and does not create an automatic restore loop;
  - proves reusable `revisionHistory` component registration for UI hosts.
