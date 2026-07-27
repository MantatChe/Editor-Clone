# Phase 0 — `@editor-clone/engine` Operation algebra specification

**Version**: 1.0.0
**Slice**: P0-S04
**Scope**: 12 Operation classes, Writer→Operation wiring, `getReversed()`, serialization, `transform()` placeholder.
**Out of scope**: full OT matrix (Phase 13), Differ (P0-S05), Undo command (P0-S12), minimum-viable OT (P0-S04b).

---

## 1. Operation (abstract base)

```ts
export abstract class Operation {
  readonly baseVersion: number;              // set by Writer before _execute()
  readonly type: string;                     // "insert"|"remove"|"reinsert"|"move"|"attribute"|"rename"|"split"|"merge"|"marker"|"rootAttribute"|"detach"|"noop"
  readonly isDocumentOperation: boolean;      // false for MarkerOperation, NoOperation, DetachOperation

  constructor(baseVersion: number) { ... }

  abstract _execute(): void;
  abstract getReversed(): Operation;         // returns a FRESH op with baseVersion=-1
  abstract clone(): Operation;               // deep clone, same baseVersion
  toJSON(): SerializedOperation;
  static fromJSON(json: SerializedOperation, doc: Document): Operation;  // dispatch by type
}
```

`SerializedOperation` shape after P13-S02: `{ __type, schemaVersion?: number, baseVersion, ...fields }` with positions serialized as `{ rootName, path }` and ranges as `{ start, end }` position-tuples. New writers emit `schemaVersion: 1`; readers still accept older payloads that omit it.

---

## 2. InsertOperation

```ts
class InsertOperation extends Operation {
  position: Position;
  nodes: Node[];
  shouldReceiveAttributes: boolean;
  type = "insert";
  isDocumentOperation = true;

  _execute(): inserts nodes at position.
  getReversed(): new RemoveOperation(position, nodes.length, graveyardPos).
  clone(), toJSON(), fromJSON.
}

Serialized:
{ __type: "insert", schemaVersion: 1, baseVersion, position: { rootName, path }, nodes: [...], shouldReceiveAttributes }
```

---

## 3. RemoveOperation

```ts
class RemoveOperation extends Operation {
  sourcePosition: Position;
  howMany: number;
  targetPosition: Position;       // in $graveyard

  type = "remove"; isDocumentOperation = true;

  _execute(): moves howMany children from sourcePosition to graveyard.
  getReversed(): new ReinsertOperation(targetPosition, howMany, sourcePosition).
```

---

## 4. ReinsertOperation extends MoveOperation

```ts
class ReinsertOperation extends MoveOperation {
  type = 'reinsert'; // all other fields inherited
}
```

---

## 5. MoveOperation

```ts
class MoveOperation extends Operation {
  sourcePosition: Position;
  howMany: number;
  targetPosition: Position;

  type = "move"; isDocumentOperation = true;

  _execute(): remove howMany from source, insert at target.
  getReversed(): move(target, howMany, source).
```

---

## 6. AttributeOperation

```ts
class AttributeOperation extends Operation {
  range: Range;
  key: string;
  oldValue: unknown;
  newValue: unknown;

  type = "attribute"; isDocumentOperation = true;

  _execute(): walks range, sets key=value on every node.
              If oldValue===newValue, no-op (still executes, just does nothing).
  getReversed(): swap oldValue/newValue.
```

---

## 7. RenameOperation

```ts
class RenameOperation extends Operation {
  position: Position;       // before the element to rename
  oldName: string;
  newName: string;

  type = "rename"; isDocumentOperation = true;

  _execute(): swap element name.
  getReversed(): swap names.
```

---

## 8. SplitOperation

```ts
class SplitOperation extends Operation {
  splitPosition: Position;        // inside the element to split
  howMany: number;               // children to move to the new element
  insertionPosition: Position;    // where the new sibling appears
  graveyardPosition?: Position;   // set only when reverting a merge (points to graveyard element to reinsert)

  type = "split"; isDocumentOperation = true;

  _execute(): create a new element (same name & attrs),
              move howMany children to it,
              insert it at insertionPosition.
              If graveyardPosition, use that element instead of creating new.
  getReversed(): new MergeOperation(sourcePosition=insertionPosition, howMany, targetPosition=...).
```

---

## 9. MergeOperation

```ts
class MergeOperation extends Operation {
  sourcePosition: Position;       // start of second element
  howMany: number;
  targetPosition: Position;       // end of first element
  deletionPosition: Position;     // where the emptied source element lives
  graveyardPosition: Position;    // where to send the emptied source element

  type = "merge"; isDocumentOperation = true;

  _execute(): move children from source to target,
              move emptied source to graveyardPosition.
              If source.name !== target.name → throw.
  getReversed(): SplitOperation(graveyardPosition, howMany, sourcePosition, deletionPosition).
```

---

## 10. MarkerOperation

```ts
class MarkerOperation extends Operation {
  name: string;
  oldRange: Range | null;
  newRange: Range | null;
  affectsData: boolean;
  markers: MarkerCollection;     // runtime reference, NOT serialized

  type = "marker"; isDocumentOperation = false;

  _execute(): calls markers._set(name, newRange) or markers._remove(name).
  getReversed(): swap oldRange/newRange.
```

---

## 11. RootAttributeOperation

```ts
class RootAttributeOperation extends Operation {
  root: RootElement;
  key: string;
  oldValue: unknown;
  newValue: unknown;

  type = "rootAttribute"; isDocumentOperation = true;

  _execute(): set root attribute.
  getReversed(): swap oldValue/newValue.
```

---

## 12. NoOperation / DetachOperation

```ts
class NoOperation extends Operation {
  type = "noop"; isDocumentOperation = false;
  _execute(): no-op.
  getReversed(): new NoOperation(-1).
}

class DetachOperation extends Operation {
  sourcePosition: Position;
  howMany: number;
  type = "detach"; isDocumentOperation = false;

  _execute(): removes from document permanently (not to graveyard).
  getReversed(): throws (detach is irreversible by design).
  toJSON(): throws (detach is not serializable — it's a session-end cleanup).
}
```

---

## 13. Writer refactor

```ts
// Document.change() now holds a batch-level operations array.
// Writer mutation methods:
//   1. Construct the Operation with baseVersion = document.version
//   2. Call operation._execute()
//   3. Push operation onto the batch array
//   4. Document.change() emits "change:data" after the batch completes.
```

`Document` changes:

- `_activeOperations: Operation[]` (pipe the batch's array in from `change()`)
- `change()` emits `change:data` after post-fixers run, passing the operations array
- `version` increments BEFORE operations execute (so `baseVersion` = pre-increment value)

---

## 14. transform() placeholder

```ts
export type PrimitiveOperation = Operation; // aliased for OT context

export interface TransformContext {
  isUndo: boolean;
  document: Document;
}

export function transform(a: Operation, b: Operation, context: TransformContext): Operation[] {
  // Check for no-conflict (non-overlapping):
  //   - InsertOperation vs RemoveOperation/MoveOperation: if positions don't overlap → pass through
  //   - AttributeOperation vs anything: always pass through (attributes commute)
  //   - MarkerOperation vs anything: always pass through
  //   - If definitely no overlap → return [a]
  //   - Otherwise → throw new NotYetImplementedError(a.type, b.type)
}
```

`NotYetImplementedError` extends `EditorCloneError` with info about which pair hit.

`OperationFactory` is just the `Operation.fromJSON` static, wrapped in a namespace that maps `type → constructor`.

---

## 15. Module exports

```ts
export * as operation from './model/operation/index.js';
```

exports: `Operation`, `InsertOperation`, `RemoveOperation`, `ReinsertOperation`, `MoveOperation`, `AttributeOperation`, `RenameOperation`, `SplitOperation`, `MergeOperation`, `MarkerOperation`, `RootAttributeOperation`, `NoOperation`, `DetachOperation`, `OperationFactory`, `transform`, `TransformContext`, `NotYetImplementedError`.
