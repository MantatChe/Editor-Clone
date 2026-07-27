<!-- SPDX-License-Identifier: MIT -->

# I-070 · `@editor-clone/collaboration-core`: unacked pending operations are not re-emitted after reconnect

|               |                                                                 |
| ------------- | --------------------------------------------------------------- |
| Severity      | 🟧 medium (silent op loss if server expects `operation` frames) |
| Status        | open                                                            |
| Discovered by | `docs/audit/per-package/collaboration.md`                       |
| Affects       | `@editor-clone/collaboration-core`                                 |
| Linked spec   | _none yet_                                                      |

## Observation

`CollaborationClient._handleOpen` (`client.ts:62-68`) sends `hello` (which embeds the current `pending` queue) and optionally a `catchup` request. It does **not** iterate `_pending` and call `_sendOperationMessage` again.

`submitOperation` is the only path that emits `kind: 'operation'` messages. If the socket drops after a local op was queued with `broadcast: true` but before `ack`, the op remains in `_pending` and is listed in the next `hello`, yet **no new `operation` frame is sent** on reconnect.

The existing test (`client.test.ts:177-193`) asserts hello includes pending metadata — it does not assert operation retransmission.

## Why it matters

Whether this is a bug depends on server contract. If the broker reconciles solely from `hello.pending`, behavior may be fine. If the broker only processes live `operation` messages, **unacked edits are stranded client-side** after reconnect until the user edits again (generating new ops). Race: two clients reconnect simultaneously with overlapping pending queues — without explicit resubmit or server-side replay, convergence relies on underspecified hello handling.

## Audit-side suggestions

1. **Document the contract** in `collaboration-core` README: either "server must act on hello.pending" or "client must resubmit pending on open."
2. **If client-owned:** on `_handleOpen`, for each pending item with `attempts > 0` or after disconnect, call `_sendOperationMessage` (with dedupe idempotency on server).
3. **Test:** disconnect before ack → reconnect → assert an `operation` message is sent OR assert integrator-visible `pending` cleared via server replay mock.

## Out of scope

- Server implementation (not in repo).
- OT transform correctness — I-007.

## Promotion path

Clarify in the same slice that hardens I-069/I-071 real-time reconnect QA.
