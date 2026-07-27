# P14-S01 — Real-time collaborative editing

## Clean-room boundary

This slice was implemented from the local Phase 14 plan, the repository's own model operation serialization, collaboration protocol, awareness protocol, cloud-services client, and OT transform matrix. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added `@editor-clone/real-time-collaboration` under `packages/real-time-collaboration`.
- Added `RealTimeCollaborationSession`, which binds a `model.Document` to `CloudServicesClient`:
  - forwards local `change:data` operations through the collaboration client with their model `baseVersion`;
  - applies accepted remote operations back into the same document through `Writer.applyOperation()` inside a non-undoable document change;
  - suppresses remote-apply echoes so receiving a remote operation does not submit it again as a local operation;
  - transforms incoming remote operations over locally optimistic queued operations using the repository collaboration transform matrix;
  - forwards acknowledgement and pending-queue events to integrators.
- Added `createCloudServicesRealTimeCollaboration()` for the common cloud-services setup path:
  - creates the shared authenticated cloud-services client;
  - wires the model document into the collaboration protocol;
  - lets the session own and destroy the created client.
- Added selection-to-awareness publishing:
  - serializes the current model cursor with `positionToJSON()`;
  - serializes multi-range selections with `rangeToJSON()`;
  - republishes selection updates when the document selection changes.
- Added remote cursor rendering:
  - renders remote cursor markers into an integrator-provided overlay container;
  - shows the remote user's display name;
  - applies the remote user's color to the marker and label;
  - uses DOM text APIs rather than HTML injection.
- Added `RealtimeLatencyWindow`:
  - tracks remote operation apply latency;
  - reports latest, count, p95, budget, and budget health;
  - uses the P14-S01 localhost budget of 100ms by default.
- Tightened awareness update ordering in `@editor-clone/collaboration-core` so multiple local awareness updates inside one clock tick still produce monotonic timestamps and are not dropped by peers as stale.
- Added an explicit dependency-rule allow entry for `@editor-clone/real-time-collaboration` importing `@editor-clone/utils`, `@editor-clone/engine`, `@editor-clone/collaboration-core`, and `@editor-clone/cloud-services-client`.

## Regression coverage

- `packages/real-time-collaboration/tests/realtimecollaboration.test.ts`
  - drives two independent model documents through one localhost-style shared WebSocket path;
  - proves Alice's local text insertion appears in Bob's document;
  - verifies Bob records the remote apply under the default 100ms p95 budget;
  - verifies Bob does not echo the remote operation back to the collaboration protocol;
  - publishes Alice's selection over awareness and renders Bob's remote cursor label with Alice's name and color.
- `packages/collaboration-core/tests/awareness.test.ts`
  - proves repeated local awareness updates in the same clock tick stay monotonic and update remote peers.
