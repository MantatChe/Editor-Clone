<!-- SPDX-License-Identifier: MIT -->

# I-069 · `@editor-clone/real-time-collaboration`: local undo/redo operations are broadcast to collaborators

|               |                                                                  |
| ------------- | ---------------------------------------------------------------- |
| Severity      | 🔴 high (collaboration-correctness — divergent multi-user state) |
| Status        | open                                                             |
| Discovered by | `docs/audit/per-package/collaboration.md`                        |
| Affects       | `@editor-clone/real-time-collaboration`, `@editor-clone/undo`          |
| Linked spec   | _none yet_                                                       |

## Observation

`RealTimeCollaborationSession._submitChange` (`session.ts:141-154`) listens to `document change:data` and submits **every** operation in the batch:

```ts
for (const operation of payload.operations) {
  const serialized = operation.toJSON();
  this.client.collaboration.submitOperation(serialized, { baseVersion: serialized.baseVersion });
}
```

There is no filter for:

- Undo/redo batches (`UndoEditing` sets `_isUndoRedo` internally but does not tag the payload)
- `payload.isUndoable === false` bulk replacements (e.g. `editor.setData` during revision restore while a session is attached)
- Local-only housekeeping operations integrators may expect to stay private

Remote operations are correctly applied with `{ isUndoable: false }` (`session.ts:161-168`), which clears the local undo stack per `UndoEditing` rules. **Local undo is not symmetric:** pressing Ctrl+Z applies inverse ops through a normal undoable `model.change()`, and those inverse ops are serialized and broadcast.

## Why it matters

Undo in a real-time editor is supposed to retract **local** intent, not publish inverse edits to every peer. Broadcasting inverse ops makes collaborators apply another user's undo as new document mutations — classic OT divergence / double-apply failure mode. The engine OT matrix (I-007) cannot fix a wrong submission policy.

Same risk for integrators who call `setData` while `RealTimeCollaborationSession` is connected: non-undoable replace batches may still be submitted unless filtered.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Skip submission when `UndoEditing` is applying undo/redo** — expose a flag on `ChangeDataPayload` (e.g. `isUndoRedo`) or listen with lower priority and consult `UndoEditing` state.
2. **Skip submission when `payload.isUndoable === false`** unless an explicit opt-in config says otherwise.
3. **Integration test:** two sessions, user A types, user B types, user A undoes — assert B's document does not receive A's inverse ops as remote operations.
4. **Integration test:** restore revision with active session — assert no spurious full-document op flood (or document expected policy).

## Out of scope

- Redesigning undo for multi-user (operation-based undo stacks) — separate product decision.
- OT matrix cell handlers — tracked in I-007.

## Promotion path

Collaboration-correctness blocker for any slice enabling Undo + RealTimeCollaboration together. Should land before multi-user QA sign-off.
