# P14-S03 — Real-time track changes (suggestion mode)

## Clean-room boundary

This slice was implemented from the local Phase 14 plan plus the repository's own model marker, typing, data conversion, and UI APIs. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added `@editor-clone/track-changes` under `packages/track-changes`.
- Added suggestion mode state and commands:
  - `toggleTrackChanges` enables/disables suggestion-mode input interception;
  - `suggestInsertion` inserts proposed text and anchors it as an operation-backed `suggestion:<suggestion-id>` marker;
  - `suggestDeletion` anchors the selected range, or the next/backward grapheme for collapsed delete/backspace, without removing content until accepted;
  - `acceptSuggestion` and `rejectSuggestion` apply or discard pending insertion/deletion suggestions;
  - `resolveSuggestionConflict` accepts a winner and rejects conflicting losers deterministically.
- Added real input interception while suggestion mode is enabled:
  - `beforeinput insertText` / `insertReplacementText` become insertion suggestions;
  - `beforeinput deleteContentBackward` / `deleteContentForward` become deletion suggestions;
  - handled inputs stop before the normal typing pipeline so direct delete/insert mutations are not applied as final edits.
- Added `TrackChangesRepository` as the suggestion source of truth:
  - stores pending, accepted, and rejected suggestions;
  - tracks original/proposed text, author, timestamps, status, and resolution;
  - detects and records overlapping pending suggestion conflicts.
- Added data conversion and serialization:
  - pending suggestions serialize as clean `<suggestion-start>` / `<suggestion-end>` data tags;
  - metadata round-trips through `data-editor-clone-suggestion`;
  - internal marker attributes are injected only for upcast and stripped during output.
- Added editing conversion that highlights suggestion ranges with accessible `span.ck-suggestion-marker` wrappers.
- Added `TrackChangesSidebarView` and `TrackChangesUI`:
  - registers reusable `trackChangesSidebar` component;
  - optionally mounts it into `trackChanges.container`;
  - lists suggestions, author, status, proposed/original text, conflicts, accept/reject controls, and conflict-resolution controls;
  - uses DOM text APIs rather than HTML injection.
- Added dependency-rule allow entry for `@editor-clone/track-changes` importing `@editor-clone/utils`, `@editor-clone/core`, `@editor-clone/engine`, `@editor-clone/ui`, `@editor-clone/paragraph`, and `@editor-clone/typing`.

## Regression coverage

- `packages/track-changes/tests/trackchanges.test.ts`
  - proves suggestion mode turns `beforeinput insertText` into an operation-backed insertion marker and prevents the direct browser edit path;
  - proves deletion suggestions leave content visible until accepted;
  - proves rejecting deletion leaves content intact and accepting deletion removes it;
  - proves suggestion metadata round-trips through clean `<suggestion-start>` / `<suggestion-end>` tags without leaking internal marker attributes;
  - proves overlapping suggestions record bidirectional conflicts;
  - proves sidebar conflict resolution accepts the selected winner, rejects losers, mutates the model deterministically, calls `trackChanges.onChange`, and unmounts on destroy;
  - proves reusable `trackChangesSidebar` registration for headless UI hosts.
