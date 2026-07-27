# P13-S03: Versioning & Snapshot/Replay

**Status**: implemented in this repository slice.
**Clean-room boundary**: based only on this repository's model tree, operation serialization, and P13 planning notes; no Reference Editor source, docs, or package internals were consulted.

## Scope

P13-S03 introduces a stable document snapshot envelope and replay path:

- `Document.toSnapshot()` emits a JSON-serializable content snapshot.
- `Document.fromSnapshot(snapshot)` reconstructs roots, root attributes, children, markers, and document version.
- `Document.replay(snapshot, operations)` hydrates the snapshot and applies a serialized operation list through `OperationFactory.fromJSON()` and `Writer.applyOperation()`.
- Snapshot payloads carry `schemaVersion: DOCUMENT_SNAPSHOT_VERSION`.
- Legacy snapshots that omit `schemaVersion` are accepted as version-1 payloads.
- Unsupported future snapshot versions fail via `EditorCloneError('engine:snapshot-invalid')`.

## Snapshot envelope

```ts
{
  schemaVersion?: number, // emitted as 1 by new writers
  version: number,
  roots: {
    [rootName: string]: {
      __nodeType: "rootElement",
      rootName: string,
      name: string,
      attributes?: Record<string, JsonValue>,
      children: SnapshotNode[]
    }
  },
  markers: Array<{
    name: string,
    range: SerializedRange,
    affectsData: boolean,
    managedUsingOperations: boolean
  }>
}
```

`$graveyard` is included in `roots` so snapshots can preserve removed content required by later reinserts, undo-adjacent replay, or merge/split reversal state.

## Replay contract

`Document.replay(snapshot, operations)`:

1. validates and hydrates the snapshot;
2. deserializes each operation against the current replay document;
3. applies operations in order inside one `Document.change()` batch;
4. returns the updated `Document`.

Operation validation remains delegated to P13-S02's operation envelope validation, so unknown future operation types remain gracefully rejected before partial operation construction.

## Validation coverage

- `packages/engine/tests/model/snapshot.test.ts` covers snapshot JSON round-tripping, document reconstruction, legacy no-version snapshots, operation replay, unsupported future snapshot versions, malformed node rejection, and replay rejection for unknown operations.
