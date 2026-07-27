# P13-S02: Operation Serialization Stability

**Status**: implemented in this repository slice.
**Clean-room boundary**: based only on this repository's Phase 0 operation algebra, P13 planning notes, and the existing runtime validation contract; no Reference Editor source, docs, or package internals were consulted.

## Scope

P13-S02 makes serialized operations safe to persist and replay across engine revisions without changing operation semantics:

- Every new `Operation.toJSON()` payload emits an explicit `schemaVersion`.
- The current supported operation serialization schema is `OPERATION_SERIALIZATION_VERSION = 1`.
- Legacy operation payloads that omit `schemaVersion` remain accepted for replay of pre-P13-S02 journals.
- Payloads with known operation types may carry extra future fields; validation ignores unknown safe keys so older compatible readers can continue.
- Payloads with an unknown `__type` or an unsupported future `schemaVersion` fail through the existing graceful `EditorCloneError('engine:operation-invalid')` path instead of constructing a partial operation.

## Wire envelope

All serializable operations now share this envelope:

```ts
{
  __type: "insert" | "remove" | "reinsert" | "move" | "attribute" | "rename" | "split" | "merge" | "marker" | "rootAttribute" | "noop" | "detach",
  schemaVersion?: number, // emitted as 1 by new writers; omitted only by legacy journals
  baseVersion: number,
  ...operationSpecificFields
}
```

`baseVersion` is still the document version the operation was authored against. `schemaVersion` describes the JSON envelope and field semantics only.

## Validation rules

- Missing `schemaVersion`: accept as a legacy payload, then validate the known operation-specific fields.
- `schemaVersion === 1`: accept when the operation type and required fields are valid.
- `schemaVersion > 1`: reject with `reason: 'unsupported-schema-version'`.
- Unknown `__type`: reject with `reason: 'unknown-type'`.
- Malformed fields, unsafe keys, non-JSON attribute values, oversized paths/nodes, and recursive node graphs continue to use the P0 runtime validation checks.

## Validation coverage

- `packages/engine/tests/model/operationfactory-validation.test.ts` asserts new serialized ops carry `schemaVersion`.
- The same test file verifies legacy no-version payload replay, graceful unknown operation rejection, and unsupported future schema-version rejection.
- Existing operation round-trip tests continue to verify that `OperationFactory.fromJSON()` preserves operation data for supported payloads.
