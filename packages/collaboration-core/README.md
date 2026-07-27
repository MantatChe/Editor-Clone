# @editor-clone/collaboration-core

Clean-room collaboration primitives. The package currently ships:

- transient awareness protocol for presence, cursors, selections, and user metadata over a shared WebSocket;
- collaboration client protocol with reconnecting WebSocket transport, base-version tracking, pending operation queue, catch-up handshake, and OT transformation hooks for acknowledged/remote operations;
- self-built CRDT primitives, with no Yjs/Automerge runtime dependency:
  - `CrdtTextDocument` for compact text/offline queues;
  - `CrdtModelDocument` for Editor-Clone model snapshots, including generic elements, per-character inline attributes, deterministic LWW attribute registers, relative positions, operation envelopes, and acknowledged tombstone pruning for virtual-rendered documents;
- offline editor stores backed by memory or IndexedDB that persist HTML, CRDT state, and queued CRDT operations.

`CrdtModelDocument` is intentionally shaped around the editor model instead of an external CRDT schema. That lets virtual rendering feed peer acknowledgement clocks and active viewport/selection anchors into `pruneCrdtModelTombstones()` so deleted atoms can be compacted without breaking ordering anchors or off-DOM cursor recovery.
