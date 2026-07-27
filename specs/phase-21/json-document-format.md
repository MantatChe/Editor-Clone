<!-- SPDX-License-Identifier: MIT -->

# Phase 21 / Slice 05 — JSON Document Format

## Scope

P21-S05 adds `@editor-clone/json-data`, a stable versioned JSON document facade separate from HTML serialization.

- Package: `@editor-clone/json-data`.
- Format marker: `editor-clone-document`.
- Format version: `1`.
- Runtime base: engine model snapshots.

## Data shape

```ts
{
  format: 'editor-clone-document',
  formatVersion: 1,
  document: DocumentSnapshot
}
```

The facade intentionally wraps the engine snapshot format instead of inventing a second tree representation.

## Behavior

- `documentToJson(documentLike)` exports any object exposing `toSnapshot()`.
- `validateJsonDocument(input)` returns recoverable success/failure results and never requires callers to catch for normal validation failures.
- `documentFromJson(input)` validates and hydrates a fresh `model.Document` from the JSON payload.
- `assertJsonDocument(input)` throws only when a caller explicitly asks for assertion semantics.
- Unknown unsafe object keys such as `__proto__`, `constructor`, and `prototype` are rejected before hydration.

## Acceptance coverage

- Unit coverage validates HTML-independent round-trip export/import through a headless editor and rejection of unsafe JSON shapes with recoverable validation output.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.
