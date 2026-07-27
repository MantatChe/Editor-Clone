<!-- SPDX-License-Identifier: MIT -->

# Collaboration — `collaboration-core` / `real-time-collaboration` / `comments` / `track-changes` / `revision-history` / `cloud-services-client`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the six P13/P14 collaboration packages. Inputs: source, tests, README, API manifests, and `docs/audit/spec-vs-implementation.md` tier row. No external package layout or decomposition cited.

## Headline

| Package                   |  Files |       LOC |  Tests | Auto | Real                                                                                                |
| ------------------------- | -----: | --------: | -----: | ---- | --------------------------------------------------------------------------------------------------- |
| `collaboration-core`      |     18 |     2,403 |     24 | 🟦   | **🟩** (transport + async envelope are production-grade; OT wiring delegates to engine — see I-007) |
| `real-time-collaboration` |      6 |       531 |      2 | 🟥   | **🟧** ↑ (engine bridge works; undo leak + 2 tests — I-069, I-071)                                  |
| `comments`                |     14 |     1,115 |      4 | 🟥   | **🟧** ↑ (marker-anchored threads complete; structural-edit tests missing — I-072)                  |
| `track-changes`           |     16 |     1,638 |      7 | 🟥   | **🟩** ↗ (richest editor plugin in the cluster; collab interaction untested)                        |
| `revision-history`        |     12 |       955 |      5 | 🟥   | **🟧** ↑ (snapshots + diff work; no retention cap — I-073)                                          |
| `cloud-services-client`   |      6 |       631 |      8 | 🟥   | **🟧** ↑ (JWT multiplex socket solid; reconnect is fixed-delay only)                                |
| **TOTAL**                 | **72** | **7,273** | **50** |      |                                                                                                     |

Cross-cutting: **comments** and **track-changes** both anchor UI overlays to engine `affectsData` markers with nearly identical editing/data conversion scaffolding (I-074). **real-time-collaboration** applies remote ops via `writer.applyOperation` inside `{ isUndoable: false }` batches — correct for OT — but forwards **every** local `change:data` operation, including undo/redo (I-069). OT correctness for structural conflicts remains tracked in **I-007** (`engine` transform matrix), not re-filed here.

---

## Per-package deep dive

### `collaboration-core` (2,403 LOC, 24 tests, 🟩)

Three subsystems exported from a single package: **awareness**, **collaboration client**, and **async collaboration envelope**.

#### Awareness protocol (`awareness/protocol.ts`, 231 LOC)

`AwarenessProtocol` is an in-memory CRDT-lite presence map keyed by `clientId`:

- Local state holds `user`, `status`, `cursor`, `selection`, `metadata`, monotonic `updatedAt`, and runtime `lastSeenAt`.
- Remote updates are last-write-wins on `updatedAt`; stale updates are dropped (`state.updatedAt <= existing.updatedAt` → no-op).
- `sweepExpired(now)` removes remotes where `now - lastSeenAt > staleTimeoutMs` (default 30s). Tests cover sweep, stale rejection, and monotonic local bumps inside one clock tick (`updatedAt + 1`).
- Wire messages: `update`, `sync`, `remove`. Validation in `awareness/validation.ts` (214 LOC) rejects malformed payloads before mutation.
- `AwarenessWebSocketBridge` (`awareness/websocket.ts`) multiplexes awareness JSON on a shared socket, filtering non-awareness envelopes via `AWARENESS_MESSAGE_TYPE` — same pattern as the collaboration client’s `COLLABORATION_MESSAGE_TYPE` filter.

**User identity:** constructor seeds `user` from options; `updateLocal` merges partial `user` patches. No server-side identity proof — expected; auth lives in `cloud-services-client`.

#### Collaboration client (`client/client.ts`, 442 LOC)

State machine:

| State                         | Entered when                                          |
| ----------------------------- | ----------------------------------------------------- |
| `idle`                        | constructed                                           |
| `connecting` / `reconnecting` | `connect()` before socket open                        |
| `connected`                   | socket `open`                                         |
| `disconnected`                | manual `disconnect()` or first close before ever open |
| `failed`                      | socket `error` or non-retryable server error          |

**Transport:** `ReconnectingWebSocket` by default; injectable `socket` / `createSocket` for tests and custom brokers.

**Protocol surface:** `hello` (includes `lastKnownVersion` + serialized `pending` queue), `catchup`, `operation`, server `ready` / `ack` / `operation` / `catchup` / `error`.

**Pending queue:** each `submitOperation` pushes a `CollaborationQueuedOperation`; on `ack` or remote `operation`, `_transformPendingQueue` runs the configured transformer against every pending item. Splitting: if transform returns multiple ops, request IDs get suffixed (`requestId:1`, `requestId:2`) with `parentRequestId` chaining.

**OT hook:** `createDocumentOperationTransformer(document, localClientId)` in `client/transform.ts` deserializes both ops, calls `model.operation.transform(pending, accepted, { aIsStrong: localClientId.localeCompare(acceptedClientId) > 0 })`, re-serializes. This is the **only** collaboration-side OT entry point; matrix gaps are engine-owned (I-007).

**Reconnect behavior:** on socket reopen, client sends fresh `hello` + optional `catchup`. Pending ops are **listed in hello** but **not automatically re-emitted as `operation` messages** — see I-070.

**Validation:** `client/validation.ts` (222 LOC) — strict schema checks on every inbound message; malformed acks throw `CollaborationProtocolError` without mutating queue (tested).

#### Async collaboration envelope (`async/*`, ~689 LOC)

Offline / email-collab path: embed comments, suggestions, and revision metadata in HTML via `<editor-async-collaboration data-state="…">`:

- `envelope.ts` — serialize, extract, strip, load, merge across two serialized copies.
- `normalization.ts` — canonical shape for threads, suggestions, revisions.
- `merge.ts` — deterministic merge: comment threads by id (newer `updatedAt` wins on `resolved`), suggestions with status rank (`accepted/rejected` > `pending`), revisions fork on id collision with different `data` (`revision-id-conflict` recorded).

This is the **cross-package glue** when real-time is unavailable: one envelope carries metadata for all three editor plugins.

#### Tests (24 cases)

Distributed across awareness (11), client (7), async (6). Client tests cover hello/catchup, ack transformation, remote op transformation, reconnect hello payload, catch-up ordering, malformed rejection, and one engine OT integration smoke test. **No multi-client property test** simulating concurrent structural edits — engine property test is separate.

---

### `real-time-collaboration` (531 LOC, 2 tests, 🟧)

Thin integration layer binding `CloudServicesClient` + engine `Document` into `RealTimeCollaborationSession`.

#### Session wiring (`session.ts`, 239 LOC)

| Listener                        | Action                                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------------------------- |
| `document change:data`          | `_submitChange` → `collaboration.submitOperation(op.toJSON())` for **each** operation in batch |
| `selection change:range`        | `updateLocalSelection` → awareness                                                             |
| `collaboration operation`       | `_applyRemoteOperation`                                                                        |
| `collaboration ack` / `pending` | re-fire session events; track `_optimisticOperations`                                          |
| `awareness change`              | `_renderRemoteCursors` + fire                                                                  |

**Remote apply path (correct):**

```ts
this.document.change(
  writer => {
    for (const serialized of transformed) {
      writer.applyOperation(model.operation.OperationFactory.fromJSON(serialized, this.document));
    }
  },
  { isUndoable: false },
);
```

Uses `applyOperation`, not a second `enqueueChange` — remote batches skip post-fixers re-entry loops and mark changes non-undoable (clears local undo stack per `UndoEditing` rules).

**Optimistic concurrency:** `_transformRemoteForOptimisticLocalState` transforms each incoming remote op against every pending local op still in the collaboration queue, using `transformSerializedOperation` with `localClientId` = remote sender and `acceptedClientId` = local client — mirrors standard OT “remote arrived while local unacked” semantics.

**Local submit path (defect):** `_submitChange` has **no guard** for undo/redo batches. `UndoEditing` applies inverse/forward ops through normal `model.change()` with default `isUndoable: true`. Those inverse ops are serialized and submitted to the server — **I-069**. Remote peers would apply another user’s undo as new edits.

Also unfiltered: `setData` restore batches (revision restore uses `isUndoable: false` on the engine side for remote apply only; local `editor.setData` during revision restore clears undo stack but is not submitted because session listens to model — actually revision restore calls setData which fires change:data with isUndoable false... need verify setData)

Actually `DataController.set` uses `{ isUndoable: false }` — undo plugin clears stacks. But `_submitChange` doesn't check isUndoable — **setData during revision restore would still submit ops if session is attached!** Revision restore + active RTC session = potential leak of full document replacement ops. Worth mentioning in I-069 scope.

#### Selection broadcast (`selection.ts`, 19 LOC)

Maps `document.selection` to `AwarenessLocalUpdate`: JSON-serialized focus position + all ranges + `isBackward`. No view-layer mapping — cursor renderer receives awareness state only.

#### Remote cursor renderer (`remotecursorrenderer.ts`, 119 LOC)

DOM overlay: absolute-positioned `<span>` per remote client with color from `user.color`, label from `user.name`. `resolveCursorRect` is injectable (tests supply fake rects). **Selection ranges from awareness are stored in a hidden child element but never positioned** — only cursor focus rect is rendered. Feature gap vs “selection highlight” marketing name, but may be intentional v1.

#### Latency (`latency.ts`, 49 LOC)

Rolling window for remote-apply latency; test asserts p95 under 100ms in fake hub scenario.

#### Factory (`createCloudServicesRealTimeCollaboration`)

Wires `CloudServicesClient` with `collaboration.document` preset, returns session with `destroyClientOnDestroy: true`.

#### Tests (2 cases)

1. Two-editor sync through fake multiplex hub (insert convergence).
2. Awareness + cursor label rendering.

**No test** for: undo during collaboration, marker ops from comments/track-changes, reconnect mid-flight, structural concurrent edit stress. **I-071**.

---

### `comments` (1,115 LOC, 4 tests, 🟧)

Marker-anchored comment threads with sidebar UI and data round-trip.

#### Model anchoring

- Marker name: `comment:<threadId>` (`commentutils.ts`).
- `AddCommentThreadCommand` adds/updates marker with `{ usingOperation: true, affectsData: true }` — marker participates in OT as `marker` operations and survives serialization via `comment-start` / `comment-end` data boundaries.
- Repository (`commentsrepository.ts`) is **metadata-only** (thread id, comments[], resolved flag); anchor truth is the model marker. `syncWithMarkerNames` creates stub threads for live markers and **deletes repository entries** when marker disappears.

#### Conversion

Mirrors track-changes pattern (see I-074):

- Data: `registerDataMarker` upcast + `markerToData` downcast with embedded `data-thread-data` JSON on start tag.
- Editing: `addMarker` / `removeMarker` downcast listeners wrap view range in `<mark class="ck-comment-marker">` with a11y `role="mark"`.
- `CommentsDataProcessor` injects/strips internal `data-editor-clone-marker-*` attrs for upcast.

#### Commands

| Command                | Behavior                                            |
| ---------------------- | --------------------------------------------------- |
| `addCommentThread`     | marker + repository upsert                          |
| `replyCommentThread`   | repository only (no marker change)                  |
| `resolveCommentThread` | repository flag; `resolved="true"` on data downcast |
| `removeCommentThread`  | removes marker + repository entry                   |

#### UI

`CommentsSidebarView` + `CommentsUI` — lists threads, reply form, resolve button. Exposes `COMMENTS_SIDEBAR_COMPONENT` for host apps.

#### Anchor stability

Engine marker operations transform ranges through insert/remove/split/merge when `managedUsingOperations: true`. **This package adds zero custom transform logic** — correctness depends entirely on engine marker OT (I-007 territory). **No test** types inside a comment range, splits paragraph, merges blocks, or deletes anchored text — **I-072**.

#### Tests (4 cases)

Happy-path anchor, HTML round-trip, sidebar wiring, component factory. **~279 LOC per test** — thin for marker + conversion surface.

---

### `track-changes` (1,638 LOC, 7 tests, 🟩)

Suggestion mode with input interception — the most complex editor plugin in this cluster.

#### Suggestion model

- Markers: `suggestion:<id>` with same `affectsData` + `usingOperation` flags as comments.
- Repository tracks `type` (`insertion` | `deletion`), `status`, `proposedText` / `originalText`, `conflictsWith[]`.
- `syncWithMarkerNames`: pending suggestions whose marker vanished → auto-`rejected` with resolution `"marker removed"`.

#### Input interception (`trackchangesediting.ts`, 590 LOC)

When suggestion mode enabled, captures `beforeinput` for insert/delete types at `priorities.highest`, prevents default, routes to `_suggestInsertion` / `_suggestDeletion`. Composition end handled separately. Fallback `input` handler for browsers without beforeinput.

**Insertion coalescing:** consecutive inserts at same position extend one pending insertion marker (`_activeInsertionSuggestionId` state machine).

**Replacement typing:** non-collapsed selection → paired deletion + insertion markers + `repository.addConflict`.

#### Accept / reject / conflict

- Accept insertion → keep text, remove marker. Reject insertion → `writer.remove(range)`.
- Accept deletion → remove text. Reject deletion → keep text.
- Replacement pairs: `_getReplacementPairAction` detects adjacent insertion+deletion ranges; accepting one side auto-resolves the paired suggestion.
- `resolveSuggestionConflict` command picks explicit winner.

#### Data layer

`suggestion-start` / `suggestion-end` tags with `data-suggestion-data` JSON; `TrackChangesDataProcessor` mirrors comments processor pattern.

#### Interaction with collaboration

When `RealTimeCollaborationSession` is active, suggestion marker add/update/remove operations flow through `change:data` and **are submitted** to the collaboration server — likely intended (markers are document operations). **No integration test** with real-time session + concurrent suggestion from two users. Overlap detection is local-only (`_findOverlappingSuggestionIds`).

#### Tests (7 cases)

beforeinput insertion, coalescing, replacement pair accept/reject, deletion suggest, data round-trip, sidebar conflicts, component factory. Good behavioral coverage for a single editor; collab cross-talk absent.

---

### `revision-history` (955 LOC, 5 tests, 🟧)

Named snapshots of `editor.getData()` HTML — **not** the engine operation log.

#### Repository (`revisionhistoryrepository.ts`, 102 LOC)

In-memory `Map<id, Revision>`. `addRevision` / `importRevisions` / `compare` / `clearDiff`. **No maximum count, byte budget, or pruning** — automatic saves accumulate forever in memory — **I-073**.

#### Editing plugin (`revisionhistoryediting.ts`, 182 LOC)

Commands: `saveRevision`, `restoreRevision`, `compareRevisions`.

**Auto-save:** configurable `changesThreshold` (default 5 model changes) and optional `intervalMs`. Skips duplicate snapshots when `latest.data === current data`. Uses `_isRestoring` guard to prevent auto-save during restore.

**Restore:** optional `saveCurrentRevision` snapshot before `editor.setData(revision.data)`. Clears diff view.

#### Diff (`revisionutils.ts`, 183 LOC)

Tokenizes HTML via Unicode-aware regex; LCS diff when `fromTokens × toTokens ≤ 600_000` cells, else prefix/suffix heuristic. Returns insert/delete/equal operations + character stats. Used by `RevisionHistoryView` for sidebar rendering (safe text nodes, no raw HTML injection in diff UI).

#### Async envelope integration

Revisions can embed in `collaboration-core` async envelope; merge forks conflicting ids.

#### Tests (5 cases)

Manual save + onChange, auto-save threshold, diff sidebar, restore without auto-save loop, component factory. **No test** for long-running auto-save memory or diff fallback on huge documents.

---

### `cloud-services-client` (631 LOC, 8 tests, 🟧)

Authenticated WebSocket multiplexer for collaboration + awareness.

#### JwtTokenManager (`auth.ts`, 115 LOC)

- Provider callback receives `{ reason, previousToken }`.
- Caches token until `expiresAt - now <= refreshMarginMs` (default 60s).
- Dedupes concurrent `refresh()` via `_refreshPromise`.
- Rejects empty/expired/malformed tokens with `CloudServicesClientError`.

**Auth placement:** default query param `token=<jwt>`; optional subprotocol mode `editor-clone.jwt.<token>`. Tokens stay in client memory / URL — **never written into model document**.

#### CloudServicesMultiplexSocket (`socket.ts`, 262 LOC)

- Single native WebSocket carries both message types (filtered downstream by each protocol).
- `connect` dedupes in-flight opens.
- `refreshAndReconnect` closes with code 4001 and reopens with fresh token.
- Auto token refresh scheduled from `expiresAt`.
- Reconnect on unexpected close: **fixed `reconnectDelayMs` default 250ms** — no exponential backoff or jitter.

#### CloudServicesClient (`client.ts`, 90 LOC)

Composes token manager, socket, `CollaborationClient`, `AwarenessProtocol`, lazy `AwarenessWebSocketBridge`. `connect()` opens socket + collaboration client; bridge announces awareness sync on open (configurable).

#### Tests (8 cases)

Token cache/refresh/validation, URL vs protocol auth modes, socket dedupe, reconnect with refresh, full client multiplex integration.

---

## Real gaps

### `collaboration-core`

1. **Pending ops not re-emitted on reconnect (I-070)** — hello advertises pending queue; client never loops `_sendOperationMessage` after reopen. Server must infer from hello alone or ops stall.
2. **OT matrix depth** — delegated to engine I-007; client assumes `transform()` is complete.
3. **No fuzz/property test** at client layer for pending-queue transformation under arbitrary ack interleaving.
4. **Async envelope size** — full comment/suggestion/revision JSON in one URL-encoded attribute; no size cap documented.

### `real-time-collaboration`

1. **Local undo/redo broadcast (I-069)** — `_submitChange` submits all operations; undo inverse ops become remote edits.
2. **Integration test density (I-071)** — 2 tests for 531 LOC glue code.
3. **Remote selection not rendered** — awareness carries selection ranges; renderer ignores them.
4. **`setData` while session active** — revision restore (and any integrator setData) may emit non-undoable bulk replace ops that still get submitted unless filtered.

### `comments`

1. **Structural edit anchor tests missing (I-072)** — split/merge/delete inside commented range untested.
2. **Repository drops thread metadata when marker temporarily absent** during transform glitch — sync is marker-authoritative with no grace period.
3. **Duplicated marker-editing scaffold (I-074)** — parallel to track-changes.

### `track-changes`

1. **No collaboration integration tests** — marker ops broadcast but dual-user suggest/accept untested.
2. **Duplicated conversion layer (I-074)**.
3. **Suggestion mode + comment markers** — overlapping `<mark>` wraps possible; no z-index/priority coordination test.

### `revision-history`

1. **Unbounded snapshot retention (I-073)** — `_revisions` Map grows without GC.
2. **Diff is HTML-string token LCS** — semantic model diff not available; large docs hit prefix/suffix fallback silently.
3. **Restore replaces entire document** — comments/suggestions markers in HTML preserved only if present in snapshot string; no merge with live collaboration state.

### `cloud-services-client`

1. **Fixed reconnect delay** — 250ms flat; thundering herd risk on mass disconnect.
2. **JWT in query string default** — visible in logs/proxies; protocol mode exists but not default.
3. **No HTTP fallback** — WebSocket-only; expected for RTC but worth documenting for air-gapped integrators.

---

## Sub-feature checklist (main audit Collaboration row)

| Sub-feature                                                 | Package                 | Status | Notes                                     |
| ----------------------------------------------------------- | ----------------------- | ------ | ----------------------------------------- |
| Awareness protocol (cursor, selection, user)                | collaboration-core      | ✅     | stale sweep + validation                  |
| Awareness WebSocket bridge                                  | collaboration-core      | ✅     | multiplex filter                          |
| Collaboration client transport                              | collaboration-core      | ✅     | ReconnectingWebSocket + injectable socket |
| Pending operation queue + OT transform hook                 | collaboration-core      | ✅     | uses engine `transform()`                 |
| Catch-up / hello handshake                                  | collaboration-core      | ✅     | pending listed in hello                   |
| Re-submit pending ops after reconnect                       | collaboration-core      | ⚠️     | metadata only — I-070                     |
| Async offline envelope (comments + suggestions + revisions) | collaboration-core      | ✅     | merge + conflict records                  |
| Engine OT matrix completeness                               | engine                  | ⚠️     | I-007 (not re-filed)                      |
| Real-time session (local submit + remote apply)             | real-time-collaboration | ⚠️     | undo leak I-069                           |
| Remote cursor overlay                                       | real-time-collaboration | ⚠️     | cursor only, not selection band           |
| Latency budget tracking                                     | real-time-collaboration | ✅     | rolling window                            |
| Inline comment anchors (markers)                            | comments                | ✅     | affectsData markers                       |
| Comment thread UI (sidebar)                                 | comments                | ✅     | reply + resolve                           |
| Comment data round-trip                                     | comments                | ✅     | comment-start/end tags                    |
| Anchor survives structural edits                            | comments                | ⚠️     | relies on engine; untested I-072          |
| Suggestion mode (input intercept)                           | track-changes           | ✅     | beforeinput + composition                 |
| Suggest insertion / deletion                                | track-changes           | ✅     | markers + repository                      |
| Accept / reject suggestions                                 | track-changes           | ✅     | including replacement pairs               |
| Suggestion conflict resolution                              | track-changes           | ✅     | overlap + paired replace                  |
| Suggestion data round-trip                                  | track-changes           | ✅     | suggestion-start/end                      |
| Manual revision snapshot                                    | revision-history        | ✅     | saveRevision command                      |
| Automatic revision snapshots                                | revision-history        | ✅     | threshold + interval                      |
| Revision diff view                                          | revision-history        | ✅     | token LCS + sidebar                       |
| Restore revision                                            | revision-history        | ✅     | setData + guard                           |
| Revision retention / GC                                     | revision-history        | ❌     | I-073                                     |
| JWT token broker                                            | cloud-services-client   | ✅     | refresh + validation                      |
| Multiplexed authenticated socket                            | cloud-services-client   | ✅     | collab + awareness                        |
| Token refresh reconnect                                     | cloud-services-client   | ✅     | code 4001 + reopen                        |
| Exponential reconnect backoff                               | cloud-services-client   | ❌     | fixed 250ms                               |

---

## Verdict

- **`collaboration-core`**: **🟩** — the strongest package in the cluster. Awareness and client protocols are defensive (validation before mutation, monotonic clocks, typed wire envelopes). Async envelope gives a credible offline merge story. Main follow-ups: reconnect resubmit semantics (I-070) and engine OT hardening (I-007).
- **`real-time-collaboration`**: **🟧** — architecturally pointed in the right direction (`applyOperation`, optimistic transform): but **undo/redo submission is a collaboration-correctness bug** (I-069) and test coverage is dangerously thin (I-071).
- **`comments`**: **🟧** — complete for marker-anchored threads, sidebar, and serialization. Needs structural-edit regression tests (I-072) and shares duplicated overlay code (I-074).
- **`track-changes`**: **🟩** ↗ — feature-rich suggestion engine with thoughtful input coalescing and conflict pairing. Editor-local quality exceeds tier label; collab + dual-user scenarios remain unverified.
- **`revision-history`**: **🟧** — snapshots and diff UI work for typical docs. Unbounded in-memory growth (I-073) is the primary production risk.
- **`cloud-services-client`**: **🟧** — clean composition, good token lifecycle tests. Transport reliability could improve (backoff); auth placement is integrator-configurable.

**5 new issues filed: I-069–I-073, I-074** (see issues directory). I-007 remains the OT matrix owner.
