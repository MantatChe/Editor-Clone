# P13-S06 — Collaboration client

## Clean-room boundary

This slice was implemented from the local Phase 13 plan, the repository's own operation serialization/OT APIs, and the P13-S05 awareness/shared-WebSocket shape. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added a versioned collaboration wire envelope separate from awareness traffic:
  - `type: "editor-clone:collaboration"`
  - `schemaVersion: 1`
  - client messages: `hello`, `operation`, `catchup`
  - server messages: `ready`, `ack`, `operation`, `catchup`, `error`
- Added `CollaborationClient` with observable `connectionState` transitions:
  - `idle` before connect;
  - `connecting` during initial socket setup;
  - `connected` on open;
  - `reconnecting` after an unexpected close or retryable server error;
  - `disconnected` after manual disconnect/destroy;
  - `failed` after socket errors or non-retryable server errors.
- Added reconnecting transport support through `reconnecting-websocket@^4` plus an injectable socket factory/socket for tests and integrators.
- Added stable client/session/request id generation through `nanoid@^5`, with deterministic injection hooks for tests.
- Maintains `baseVersion` as the latest confirmed server version.
- Maintains a pending operation queue with request ids, parent request ids, base versions, attempt counts, and submitted timestamps.
- Sends local operations immediately when the socket is open, and keeps them in the pending queue until an `ack` arrives.
- On open/reopen, sends:
  - `hello` with `lastKnownVersion` and the pending queue;
  - `catchup` request from the latest confirmed `baseVersion`.
- Applies server acknowledgements:
  - removes the matching pending operation;
  - advances `baseVersion` to the server version;
  - transforms remaining pending operations against the accepted operation.
- Applies remote operations and catch-up batches:
  - ignores operations from the local client;
  - advances `baseVersion`;
  - transforms all pending local operations against each accepted remote operation;
  - emits `operation` events with accepted operation details.
- Added default operation transformation through the repository's own `model.operation.transform()` matrix when a `model.Document` is supplied.
- Allows custom operation transformers for integration tests or future server/client protocol variants.
- Ignores clearly non-collaboration JSON envelopes on a shared WebSocket so awareness traffic can coexist on the same transport.
- Validates inbound/outbound collaboration envelopes and serialized operations before mutating queue state.

## Regression coverage

- `packages/collaboration-core/tests/client.test.ts`
  - initial connect announces `hello` and `catchup`;
  - `connectionState` emits observable state changes;
  - local operations queue, send, and are removed on ack;
  - remaining pending operations transform on ack;
  - remote operations transform pending operations and emit `operation` events;
  - reopen sends state catch-up with current base version and pending queue;
  - catch-up batches are applied in order;
  - non-collaboration envelopes are ignored;
  - malformed payloads are rejected without mutating the queue;
  - serialized operation transform delegates to the engine OT matrix.
