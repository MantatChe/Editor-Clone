// SPDX-License-Identifier: MIT

export { Operation, type OpType } from './operation.js';
export { InsertOperation } from './insertoperation.js';
export { RemoveOperation } from './removeoperation.js';
export { ReinsertOperation } from './reinsertoperation.js';
export { MoveOperation } from './moveoperation.js';
export { AttributeOperation } from './attributeoperation.js';
export { RenameOperation } from './renameoperation.js';
export { SplitOperation } from './splitoperation.js';
export { MergeOperation } from './mergeoperation.js';
export { MarkerOperation } from './markeroperation.js';
export { RootAttributeOperation } from './rootattributeoperation.js';
export { NoOperation } from './nooperation.js';
export { DetachOperation } from './detachoperation.js';
export { OperationFactory } from './operationfactory.js';
export { assertSerializableNode, assertSerializedOperation } from './operationvalidation.js';
export { OPERATION_SERIALIZATION_VERSION } from './serialization.js';
export { transform, type TransformContext, type TransformHandler } from './transform.js';
export { NotYetImplementedError } from './notyetimplementederror.js';
export type {
	SerializedOperation,
	SerializedOperationBase,
	SerializedOperationType,
	SerializedPosition,
	SerializedRange,
	SerializableNode,
} from './serialize.js';
export {
	positionToJSON,
	rangeToJSON,
	nodeToJSON,
	nodeFromJSON,
	deserializePosition,
	deserializeRange,
} from './serialize.js';
