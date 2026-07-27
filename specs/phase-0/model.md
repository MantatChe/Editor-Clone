# Phase 0 — `@editor-clone/engine` Model layer specification

**Version**: 1.0.0  
**Slice**: P0-S03  
**Scope**: Model tree, Position/Range, Schema, Markers, Selection, Document, Writer.  
**Out of scope**: real Operations (P0-S04), Differ (P0-S05), View (P0-S06).

This spec is _operational_, not exhaustive. Each section lists the **minimum public surface** the slice ships. Methods marked `_` are module-internal; api-extractor must not expose them.

---

## 1. Node tree

### `Node` (abstract)

```ts
export abstract class Node {
  readonly parent: Element | DocumentFragment | null;
  readonly index: number | null; // computed lazily from parent
  readonly startOffset: number | null; // sum of previous siblings' offsetSize
  readonly endOffset: number | null;
  readonly offsetSize: number; // Text: data.length; Element: 1
  readonly root: Node | DocumentFragment;
  readonly document: Document | null; // null when detached
  getAttribute(key: string): unknown;
  hasAttribute(key: string): boolean;
  getAttributes(): IterableIterator<[string, unknown]>;
  getAttributeKeys(): IterableIterator<string>;
  getPath(): number[]; // offsets from root
  getCommonAncestor(other: Node, options?: { includeSelf?: boolean }): Element | DocumentFragment | null;
  isAttached(): boolean;
  toJSON(): unknown;
}
```

**Invariants**: `parent` is the single source of truth; `index/startOffset/endOffset` are derived. `root` walks parent chain until null. `isAttached()` returns true iff `root` is a `RootElement` whose document is non-null.

### `Text extends Node`

```ts
export class Text extends Node {
  readonly data: string;
  readonly offsetSize: number; // = data.length
  _clone(): Text;
}
```

Immutable. Split/merge happens via Operations creating new Text nodes.

### `TextProxy`

```ts
export class TextProxy {
  readonly textNode: Text;
  readonly offsetInText: number;
  readonly data: string;
  readonly offsetSize: number;
  readonly parent: Element | DocumentFragment | null;
  getAttribute(key: string): unknown;
  hasAttribute(key: string): boolean;
  getAttributes(): IterableIterator<[string, unknown]>;
}
```

A read-only view over a substring; **not** a `Node`.

### `Element extends Node`

```ts
export class Element extends Node {
  readonly name: string;
  readonly childCount: number;
  readonly maxOffset: number; // sum of children's offsetSize
  readonly isEmpty: boolean;
  getChild(index: number): Node | undefined;
  getChildIndex(node: Node): number | null;
  getChildAtOffset(offset: number): Node | undefined;
  getChildStartOffset(node: Node): number | null;
  offsetToIndex(offset: number): number;
  getChildren(): IterableIterator<Node>;

  // Internal mutation API — used only by Writer/Operations
  _insertChild(index: number, items: Node | Iterable<Node>): void;
  _removeChildren(index: number, howMany?: number): Node[];
  _setAttribute(key: string, value: unknown): void;
  _removeAttribute(key: string): boolean;
}
```

### `RootElement extends Element`

```ts
export class RootElement extends Element {
  readonly rootName: string;
  readonly document: Document;
}
```

### `DocumentFragment`

```ts
export class DocumentFragment {
  readonly childCount: number;
  readonly maxOffset: number;
  readonly isEmpty: boolean;
  readonly parent: null;
  readonly root: DocumentFragment;
  readonly document: null;
  markers: Map<string, Range>;
  getChild(index: number): Node | undefined;
  getChildren(): IterableIterator<Node>;
  offsetToIndex(offset: number): number;
  _insertChild(index: number, items: Node | Iterable<Node>): void;
  _removeChildren(index: number, howMany?: number): Node[];
  toJSON(): unknown;
}
```

Standalone tree root (clipboard model representation).

---

## 2. Position / Range

### `Position`

```ts
export type PositionStickiness = 'toNone' | 'toNext' | 'toPrevious';

export class Position {
  readonly root: RootElement | DocumentFragment;
  readonly path: readonly number[];
  readonly stickiness: PositionStickiness;
  readonly offset: number; // last segment of path
  readonly parent: Element | DocumentFragment;
  readonly index: number | null; // child index at this position
  readonly nodeBefore: Node | null;
  readonly nodeAfter: Node | null;
  readonly textNode: Text | null; // non-null when position is inside a Text
  readonly isAtStart: boolean;
  readonly isAtEnd: boolean;

  static fromParentAndOffset(parent: Element | DocumentFragment, offset: number): Position;

  isEqual(other: Position): boolean;
  isBefore(other: Position): boolean;
  isAfter(other: Position): boolean;
  isTouching(other: Position): boolean;
  compareWith(other: Position): 'same' | 'before' | 'after' | 'different';
  getShiftedBy(shift: number): Position;
  getLastMatchingPosition(
    skip: (value: { type: 'text' | 'elementStart' | 'elementEnd'; item: Node | undefined }) => boolean,
    options?: { direction?: 'forward' | 'backward' },
  ): Position;
}
```

### `Range`

```ts
export class Range {
  readonly start: Position;
  readonly end: Position;
  readonly isCollapsed: boolean;
  readonly isFlat: boolean; // start.parent === end.parent
  readonly root: RootElement | DocumentFragment;
  containsPosition(position: Position): boolean;
  containsRange(other: Range, loose?: boolean): boolean;
  getIntersection(other: Range): Range | null;
  getMinimalFlatRanges(): Range[];
  *getWalker(options?: { singleCharacters?: boolean }): IterableIterator<{
    type: 'elementStart' | 'elementEnd' | 'text';
    item: Node | TextProxy;
    previousPosition: Position;
    nextPosition: Position;
    length: number;
  }>;
  isEqual(other: Range): boolean;
  static createIn(element: Element | DocumentFragment): Range;
  static createOn(item: Node): Range;
  static createFromPositionAndShift(position: Position, shift: number): Range;
}
```

### `LiveRange extends Range`

```ts
export class LiveRange extends Range {
  detach(): void;
}
```

Re-resolves `start`/`end` lazily — for P0-S03 it simply holds positions; transformation hooks land in P0-S04 alongside Operations. Emits `change:range` and `change:content` (no-op until Differ in P0-S05).

---

## 3. Schema

```ts
export interface SchemaItemDefinition {
  inheritAllFrom?: string;
  inheritTypesFrom?: string | string[];
  allowIn?: string | string[];
  allowChildren?: string | string[];
  allowAttributes?: string | string[];
  isBlock?: boolean;
  isInline?: boolean;
  isLimit?: boolean;
  isObject?: boolean;
  isContent?: boolean;
  isSelectable?: boolean;
}

export interface SchemaCompiledDefinition {
  name: string;
  allowIn: ReadonlySet<string>;
  allowChildren: ReadonlySet<string>;
  allowAttributes: ReadonlySet<string>;
  isBlock: boolean;
  isInline: boolean;
  isLimit: boolean;
  isObject: boolean;
  isContent: boolean;
  isSelectable: boolean;
}

export class Schema {
  register(name: string, definition?: SchemaItemDefinition): void;
  extend(name: string, definition: SchemaItemDefinition): void;
  isRegistered(name: string): boolean;
  getDefinition(elementOrName: string | Element): SchemaCompiledDefinition | undefined;
  getDefinitions(): IterableIterator<SchemaCompiledDefinition>;
  isBlock(item: string | Element): boolean;
  isInline(item: string | Element): boolean;
  isLimit(item: string | Element): boolean;
  isObject(item: string | Element): boolean;
  isContent(item: string | Element): boolean;
  isSelectable(item: string | Element): boolean;
  checkChild(parent: Element | DocumentFragment, child: string | Node): boolean;
  checkAttribute(item: string | Element | Text, attributeName: string): boolean;
}
```

Built-in registrations: `$root`, `$container`, `$block`, `$blockObject`, `$inlineObject`, `$text`, `$marker`, `$clipboardHolder`, `$documentFragment`.

---

## 4. Markers

```ts
export class Marker {
  readonly name: string;
  readonly affectsData: boolean;
  readonly managedUsingOperations: boolean;
  getRange(): Range;
  getStart(): Position;
  getEnd(): Position;
}

export class MarkerCollection extends Emitter {
  has(name: string): boolean;
  get(name: string): Marker | undefined;
  getAll(): IterableIterator<Marker>;
  _set(name: string, range: Range, options?: { affectsData?: boolean; managedUsingOperations?: boolean }): Marker;
  _remove(name: string): boolean;
}
```

Fires `update:<name>` on `_set`/`_remove`.

---

## 5. Selection

```ts
export interface SelectionPlaceOptions {
  backward?: boolean;
}

export class Selection extends Emitter {
  readonly rangeCount: number;
  readonly anchor: Position | null;
  readonly focus: Position | null;
  readonly isCollapsed: boolean;
  readonly isBackward: boolean;
  getFirstRange(): Range | null;
  getLastRange(): Range | null;
  getFirstPosition(): Position | null;
  getLastPosition(): Position | null;
  getRanges(): IterableIterator<Range>;
  containsEntireContent(element?: Element): boolean;
  getSelectedElement(): Node | null;
  setTo(
    args: Range | Range[] | Position | { node: Node; offset?: number } | Selection | null,
    options?: SelectionPlaceOptions,
  ): void;
  setFocus(position: Position): void;
  getAttribute(key: string): unknown;
  hasAttribute(key: string): boolean;
  getAttributes(): IterableIterator<[string, unknown]>;
  setAttribute(key: string, value: unknown): void;
  removeAttribute(key: string): void;
}
```

### `DocumentSelection extends Selection`

Adds gravity override (`_overrideGravity` / `_restoreGravity`). Auto-attaches to the Document and re-validates on every change batch.

---

## 6. Document & Writer

```ts
export class Document extends Observable {
  readonly version: number;
  readonly schema: Schema;
  readonly selection: DocumentSelection;
  readonly markers: MarkerCollection;
  createRoot(elementName?: string, rootName?: string): RootElement;
  getRoot(rootName?: string): RootElement | null;
  getRootNames(): string[];
  change<T>(callback: (writer: Writer) => T): T;
  enqueueChange(callback: (writer: Writer) => void): void;
  registerPostFixer(callback: (writer: Writer) => boolean): void;
  toJSON(): unknown;
}

export class Writer {
  readonly model: Document;
  createElement(name: string, attributes?: Record<string, unknown>): Element;
  createText(data: string, attributes?: Record<string, unknown>): Text;
  cloneElement(element: Element, deep?: boolean): Element;
  insert(item: Node | DocumentFragment, target: Position | Element | DocumentFragment, offset?: number | 'end'): void;
  insertElement(
    name: string,
    attributes: Record<string, unknown> | Position | Element | DocumentFragment,
    target?: Position | Element | DocumentFragment,
    offset?: number | 'end',
  ): Element;
  insertText(
    data: string,
    attributes: Record<string, unknown> | Position | Element | DocumentFragment,
    target?: Position | Element | DocumentFragment,
    offset?: number | 'end',
  ): Text;
  append(item: Node, parent: Element | DocumentFragment): void;
  appendText(data: string, parent: Element | DocumentFragment): Text;
  remove(itemOrRange: Node | Range): void;
  move(range: Range, target: Position): void;
  rename(element: Element, newName: string): void;
  setAttribute(key: string, value: unknown, itemOrRange: Node | Range): void;
  removeAttribute(key: string, itemOrRange: Node | Range): void;
  clearAttributes(itemOrRange: Node | Range): void;
  setSelection(args: Parameters<Selection['setTo']>[0], options?: SelectionPlaceOptions): void;
  setSelectionFocus(position: Position): void;
  setSelectionAttribute(key: string, value: unknown): void;
  removeSelectionAttribute(key: string): void;
  addMarker(name: string, options: { range: Range; usingOperation: boolean; affectsData?: boolean }): Marker;
  updateMarker(nameOrMarker: string | Marker, options: { range?: Range; affectsData?: boolean }): void;
  removeMarker(nameOrMarker: string | Marker): void;
  createPositionAt(
    target: Element | DocumentFragment | Position,
    offset?: number | 'end' | 'before' | 'after',
  ): Position;
  createPositionAfter(node: Node): Position;
  createPositionBefore(node: Node): Position;
  createRange(start: Position, end?: Position): Range;
  createRangeIn(element: Element | DocumentFragment): Range;
  createRangeOn(item: Node): Range;
  split(position: Position, limitElement?: Element): { position: Position; range: Range };
  merge(position: Position): void;
}
```

**Writer is constructed only inside `Document.change(callback)`** — direct construction is module-internal.

### `Document.change` semantics

- Synchronous. Returns the callback's return value.
- Re-entrant: nested `change` calls join the current batch.
- After the user callback returns, post-fixers run in registration order. Loop until a full pass yields no changes.
- Each top-level `change` increments `version` by 1.
- `enqueueChange` queues to run after the current batch (sync micro-flush, not async).

### Operations stub

This slice does NOT ship real Operations. Writer mutations call internal helpers that perform the mutation directly on the tree. P0-S04 will replace those with real `Operation` classes and an `_applyOperation` queue.

---

## 7. Module exports

```ts
// packages/engine/src/index.ts
export * as model from './model/index.js';
```

`model` namespace exports: `Node`, `Text`, `TextProxy`, `Element`, `RootElement`, `DocumentFragment`, `Position`, `Range`, `LiveRange`, `Schema`, `Marker`, `MarkerCollection`, `Selection`, `DocumentSelection`, `Document`, `Writer`, plus the public types listed above.
