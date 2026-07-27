// SPDX-License-Identifier: MIT

export { Node, type NodeParent } from './node.js';
export { Text } from './text.js';
export { TextProxy } from './textproxy.js';
export { Element } from './element.js';
export { RootElement } from './rootelement.js';
export { DocumentFragment } from './documentfragment.js';
export { Position, type PositionStickiness, type PositionRoot, type PositionRelation } from './position.js';
export { Range, type RangeWalkerItem } from './range.js';
export { LiveRange } from './liverange.js';
export { Schema, type SchemaItemDefinition, type SchemaCompiledDefinition } from './schema.js';
export { Marker, MarkerCollection, type MarkerData } from './marker.js';
export {
	DOCUMENT_SNAPSHOT_VERSION,
	type DocumentSnapshot,
	type SerializedSnapshotElement,
	type SerializedSnapshotMarker,
	type SerializedSnapshotNode,
	type SerializedSnapshotRoot,
	type SerializedSnapshotText,
	type SnapshotAttributes,
	type SnapshotJsonValue,
} from './snapshot.js';
export { Selection, type SelectionPlaceOptions, type SelectionSetTarget } from './selection.js';
export { DocumentSelection, type SelectionGravity } from './documentselection.js';
export {
	Document,
	type PostFixer,
	type ChangeDataPayload,
	type DocumentChangeOptions,
	type ModifySelectionOptions,
	type SerializedSelection,
} from './document.js';
export { Writer, type WriterTarget, type WriterOffset, type InsertObjectOptions, type InsertObjectTarget } from './writer.js';
export {
	Differ,
	type DiffItem,
	type DiffItemInsert,
	type DiffItemRemove,
	type DiffItemAttribute,
	type DiffItemMarker,
	type MarkerDiffData,
} from './differ.js';
export { History } from './history.js';
export * as operation from './operation/index.js';
