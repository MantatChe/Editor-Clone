# P14-S02 — Real-time comments

## Clean-room boundary

This slice was implemented from the local Phase 14 plan, the repository's own model marker/data-conversion APIs, and the clean-room collaboration package surfaces. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added `@editor-clone/comments` under `packages/comments`.
- Added comment thread anchoring with model markers named `comment:<thread-id>`:
  - `addCommentThread` creates or updates an operation-backed marker with `affectsData: true`;
  - `replyCommentThread` appends replies to an existing thread;
  - `resolveCommentThread` toggles thread resolution state;
  - `removeCommentThread` removes the marker and repository entry.
- Added `CommentsRepository` as the thread source of truth:
  - stores cloned thread snapshots;
  - normalizes user/thread ids;
  - imports serialized thread metadata from data tags;
  - prunes repository state to the live marker set so removed anchors cannot leave stale sidebar rows.
- Added `CommentsDataProcessor`:
  - maps clean external `<comment-start>` / `<comment-end>` data tags into the engine's internal data-marker attributes before upcast;
  - strips internal marker attributes back out during serialization;
  - preserves `thread-id` and encoded `data-editor-clone-comment-thread` payloads for round-trip metadata.
- Added data conversion for comments:
  - upcasts `<comment-start thread-id="…">` / `<comment-end thread-id="…">` pairs into `comment:<thread-id>` model markers;
  - downcasts comment markers back to `<comment-start>` / `<comment-end>` tags;
  - writes thread metadata on start boundaries and `resolved="true"` for resolved threads.
- Added editing conversion that highlights anchored ranges in the live editing view with `mark.ck-comment-marker` elements and accessible labels.
- Added `CommentsSidebarView` and `CommentsUI`:
  - registers the reusable `commentsSidebar` component;
  - optionally mounts it into `comments.container`;
  - lists open/resolved threads, comment bodies, reply controls, and resolve/reopen controls;
  - uses DOM text APIs and explicit event wiring rather than HTML injection.
- Added dependency-rule allow entry for `@editor-clone/comments` importing `@editor-clone/utils`, `@editor-clone/core`, `@editor-clone/engine`, `@editor-clone/ui`, and `@editor-clone/paragraph`.

## Regression coverage

- `packages/comments/tests/comments.test.ts`
  - proves a new thread creates an operation-backed `affectsData` `comment:<thread-id>` marker over the selected range;
  - proves comment anchors and thread metadata round-trip through clean `<comment-start>` / `<comment-end>` data tags without leaking internal marker attributes;
  - proves a reloaded editor restores the marker range, resolved state, and replies from serialized data;
  - proves the sidebar renders threads, submits replies, toggles resolve state, calls `comments.onChange`, and unmounts on destroy;
  - proves the reusable `commentsSidebar` UI component is registered for headless UI hosts.
