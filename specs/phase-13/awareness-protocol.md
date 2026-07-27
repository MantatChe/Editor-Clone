# P13-S05 — Awareness protocol

## Clean-room boundary

This slice was implemented from the local architecture notes for presence/awareness and the existing serialized model-position types. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added `@editor-clone/collaboration-core` as the collaboration primitive package for Phase 13.
- Added a versioned awareness wire envelope:
  - `type: "editor-clone:awareness"`
  - `schemaVersion: 1`
  - `kind: "sync" | "update" | "remove"`
  - `senderId` and monotonic `sentAt` metadata.
- Added transient presence state for each connected client:
  - user id/name/color/avatar/metadata;
  - `online | away | busy` status;
  - model cursor position;
  - multi-range selection plus direction;
  - JSON-safe freeform metadata.
- Added `AwarenessProtocol` for local updates, remote sync/update/remove application, change/outgoing events, stale-update suppression, deterministic state enumeration, and expiry sweeping.
- Kept persistence boundaries explicit: wire state contains only publishable awareness data; `lastSeenAt` exists only in runtime state and no server/storage API is introduced by this slice.
- Added `AwarenessWebSocketBridge` to share an existing WebSocket transport with collaboration traffic. It announces on bind/open, sends local updates/removes, receives inbound payloads, ignores clearly non-awareness JSON envelopes, and unregisters listeners on destroy.
- Added schema validation for inbound and outbound awareness messages:
  - protocol type/version/kind checks;
  - required user/client/timestamp fields;
  - cursor/range shape and same-root ranges;
  - bounded selection/path sizes;
  - JSON metadata depth/key limits, cycle rejection, non-finite number rejection, and unsafe key rejection.

## Regression coverage

- `packages/collaboration-core/tests/awareness.test.ts`
  - broadcasts local cursor, selection, and metadata updates;
  - applies update, sync, and remove messages;
  - ignores stale updates for the same client;
  - sweeps expired transient states;
  - rejects malformed messages without mutating state;
  - bridges awareness traffic over an existing WebSocket-like transport;
  - ignores non-awareness JSON messages on a shared WebSocket;
  - skips sends when the socket is not open;
  - detaches socket listeners on destroy;
  - surfaces invalid inbound socket payloads.
