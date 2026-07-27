# P13-S07 — Collaboration server

## Clean-room boundary

This slice was implemented from the local Phase 13 plan, the repository's own collaboration wire envelope, snapshot/replay APIs, and OT transform matrix. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added `@editor-clone/collaboration-server` under `servers/collaboration-server`.
- Added a `DocumentSession` per document with:
  - default empty model document/root creation;
  - accepted-operation journal;
  - idempotent request replay using request ids;
  - connection tracking and disconnect cleanup;
  - catch-up batches by `serverVersion`.
- Added server-side operation acceptance:
  - validates message/document/base-version consistency;
  - rejects future `baseVersion` conflicts with retryable protocol errors;
  - transforms stale incoming operations through the already-accepted journal using the repository OT matrix;
  - applies accepted operations through `Document.change(..., { isUndoable: false })` and `Writer.applyOperation()`;
  - emits acknowledgements to the sender and remote operation broadcasts to other connections.
- Added snapshot/replay persistence seam:
  - `CollaborationPersistenceAdapter` exposes `loadDocument()` and `saveSnapshot()`;
  - saved records contain document id, snapshot, version, operation journal, and update timestamp;
  - no database driver is bundled, so Postgres remains an integrator-owned adapter.
- Added periodic/threshold snapshot hooks via `snapshotIntervalMs` and `snapshotEveryOperations`.
- Added Fastify integration:
  - `createCollaborationFastifyServer()` registers `@fastify/websocket`;
  - default WebSocket route: `/collaboration/:documentId`;
  - default health route: `/healthz`;
  - shared sockets ignore non-collaboration envelopes so awareness traffic can coexist.
- Extended the API Extractor gate to scan workspace servers with `api-extractor.json`, not only packages.

## Regression coverage

- `servers/collaboration-server/tests/session.test.ts`
  - accepts operations, transforms stale operations, and broadcasts accepted remote operations;
  - returns catch-up batches;
  - deduplicates duplicate request ids without reapplying operations;
  - rejects future base-version conflicts without mutating document state;
  - persists snapshots through the adapter interface;
  - replays persisted operations from a snapshot.
- `servers/collaboration-server/tests/server.test.ts`
  - binds WebSocket-like sockets through the controller;
  - ignores awareness envelopes on the shared transport;
  - sends ready/catch-up on hello;
  - removes peers on disconnect;
  - exposes the Fastify health route.
