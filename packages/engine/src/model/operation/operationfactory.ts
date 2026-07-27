// SPDX-License-Identifier: MIT

import type { Document } from '../document.js';
import type { Operation } from './operation.js';
import { deserializePosition, deserializeRange, nodeFromJSON } from './serialize.js';
import { assertSerializedOperation } from './operationvalidation.js';
import { InsertOperation } from './insertoperation.js';
import { RemoveOperation } from './removeoperation.js';
import { ReinsertOperation } from './reinsertoperation.js';
import { MoveOperation } from './moveoperation.js';
import { AttributeOperation } from './attributeoperation.js';
import { RenameOperation } from './renameoperation.js';
import { SplitOperation } from './splitoperation.js';
import { MergeOperation } from './mergeoperation.js';
import { MarkerOperation } from './markeroperation.js';
import { RootAttributeOperation } from './rootattributeoperation.js';
import { NoOperation } from './nooperation.js';
import { DetachOperation } from './detachoperation.js';

export const OperationFactory = {
	fromJSON(input: unknown, doc: Document): Operation {
		const json = assertSerializedOperation(input);
		switch (json.__type) {
			case 'insert':
				return new InsertOperation(
					json.baseVersion,
					deserializePosition(doc, json.position),
					json.nodes.map(nodeFromJSON),
					json.shouldReceiveAttributes,
				);
			case 'remove':
				return new RemoveOperation(
					json.baseVersion,
					deserializePosition(doc, json.sourcePosition),
					json.howMany,
					deserializePosition(doc, json.targetPosition),
				);
			case 'reinsert':
				return new ReinsertOperation(
					json.baseVersion,
					deserializePosition(doc, json.sourcePosition),
					json.howMany,
					deserializePosition(doc, json.targetPosition),
				);
			case 'move':
				return new MoveOperation(
					json.baseVersion,
					deserializePosition(doc, json.sourcePosition),
					json.howMany,
					deserializePosition(doc, json.targetPosition),
				);
			case 'attribute':
				return new AttributeOperation(
					json.baseVersion,
					deserializeRange(doc, json.range),
					json.key,
					json.oldValue,
					json.newValue,
				);
			case 'rename':
				return new RenameOperation(
					json.baseVersion,
					deserializePosition(doc, json.position),
					json.oldName,
					json.newName,
				);
			case 'split':
				return new SplitOperation(
					json.baseVersion,
					deserializePosition(doc, json.splitPosition),
					json.howMany,
					deserializePosition(doc, json.insertionPosition),
					json.graveyardPosition ? deserializePosition(doc, json.graveyardPosition) : undefined,
				);
			case 'merge':
				return new MergeOperation(
					json.baseVersion,
					deserializePosition(doc, json.sourcePosition),
					json.howMany,
					deserializePosition(doc, json.targetPosition),
					deserializePosition(doc, json.deletionPosition),
					deserializePosition(doc, json.graveyardPosition),
				);
			case 'marker':
				return new MarkerOperation(
					json.baseVersion,
					json.name,
					json.oldRange ? deserializeRange(doc, json.oldRange) : null,
					json.newRange ? deserializeRange(doc, json.newRange) : null,
					json.affectsData,
					doc.markers,
				);
			case 'rootAttribute': {
				const root = doc.getRoot(json.rootName);
				if (!root) throw new Error(`OperationFactory.fromJSON: unknown root '${json.rootName}'`);
				return new RootAttributeOperation(json.baseVersion, root, json.key, json.oldValue, json.newValue);
			}
			case 'noop':
				return new NoOperation(json.baseVersion);
			case 'detach':
				return new DetachOperation(
					json.baseVersion,
					deserializePosition(doc, json.sourcePosition),
					json.howMany,
				);
			default:
				throw new Error(
					`OperationFactory.fromJSON: unknown type '${String((input as { __type?: unknown }).__type)}'`,
				);
		}
	},
};
