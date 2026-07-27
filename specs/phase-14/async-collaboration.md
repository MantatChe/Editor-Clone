# P14-S06 Async collaboration mode

- Scope: `packages/collaboration-core/src/async/**`.
- Provides a clean-room serialized-data envelope, `<editor-async-collaboration data-state="...">`, for offline collaboration metadata.
- Persists and reloads comments, track-changes suggestions, and revision-history snapshots without a live collaboration server.
- Merges multiple saved offline states on the next document load: comment replies union by id/body, suggestions choose the latest status while preserving conflicts, revisions stay immutable and conflicting revision ids are forked deterministically.
- The editor body passed to `setData()` is stripped of transport envelopes; `saveAsyncCollaborationData()` writes exactly one fresh envelope back to serialized data.
- No the reference editor vendor source, docs, package code, or generated bundles were inspected.
