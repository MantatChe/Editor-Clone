// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';

export const CRDT_MODEL_DOCUMENT_VERSION = 1;

export interface CrdtModelId {
	readonly clientId: string;
	readonly clock: number;
}

export interface CrdtModelRootRef {
	readonly rootName: string;
}

export interface CrdtModelElementRef {
	readonly elementId: CrdtModelId;
}

export type CrdtModelParentRef = CrdtModelRootRef | CrdtModelElementRef;

export type CrdtModelJsonValue =
	| null
	| string
	| number
	| boolean
	| readonly CrdtModelJsonValue[]
	| { readonly [key: string]: CrdtModelJsonValue };

export type CrdtModelAttributes = Record<string, CrdtModelJsonValue>;

export interface CrdtModelRoot {
	readonly rootName: string;
	readonly name: string;
	readonly attributes?: CrdtModelAttributes;
}

export interface CrdtModelItemBase {
	readonly id: CrdtModelId;
	readonly parent: CrdtModelParentRef;
	readonly after: CrdtModelId | null;
	readonly attributes?: CrdtModelAttributes;
	readonly attributeVersions?: Readonly<Record<string, CrdtModelId>>;
	readonly deleted?: boolean;
}

export interface CrdtModelElementItem extends CrdtModelItemBase {
	readonly kind: 'element';
	readonly name: string;
}

export interface CrdtModelTextItem extends CrdtModelItemBase {
	readonly kind: 'text';
	readonly value: string;
}

export type CrdtModelItem = CrdtModelElementItem | CrdtModelTextItem;

export interface CrdtModelDocument {
	readonly schemaVersion: typeof CRDT_MODEL_DOCUMENT_VERSION;
	readonly clientId: string;
	readonly clock: number;
	readonly roots: readonly CrdtModelRoot[];
	readonly items: readonly CrdtModelItem[];
	readonly markers?: readonly model.SerializedSnapshotMarker[];
}

export interface CrdtModelPosition {
	readonly rootName: string;
	readonly path: readonly number[];
}

export interface CrdtModelRange {
	readonly start: CrdtModelPosition;
	readonly end: CrdtModelPosition;
}

export interface CrdtModelInsertOperation {
	readonly type: 'insert';
	readonly items: readonly CrdtModelItem[];
}

export interface CrdtModelDeleteOperation {
	readonly type: 'delete';
	readonly ids: readonly CrdtModelId[];
}

export interface CrdtModelAttributePatch {
	readonly id: CrdtModelId;
	readonly stamp: CrdtModelId;
	readonly attributes: CrdtModelAttributes;
	readonly remove?: readonly string[];
}

export interface CrdtModelAttributeOperation {
	readonly type: 'attribute';
	readonly patches: readonly CrdtModelAttributePatch[];
}

export type CrdtModelOperation = CrdtModelInsertOperation | CrdtModelDeleteOperation | CrdtModelAttributeOperation;

export type CrdtModelRelativePositionBias = 'before' | 'after';

export interface CrdtModelRelativePosition {
	readonly rootName: string;
	readonly parent: CrdtModelParentRef;
	readonly before?: CrdtModelId;
	readonly after?: CrdtModelId;
	readonly bias: CrdtModelRelativePositionBias;
	readonly fallbackPath: readonly number[];
}

export interface CrdtModelTombstonePruneOptions {
	/**
	 * Tombstones whose ids are at or below this per-client clock are safe to compact.
	 * Callers should feed this from peer acknowledgement/vector-clock state.
	 */
	readonly acknowledgedClocks: Readonly<Record<string, number>>;
	/** Keep tombstones referenced by live selections/cursors even when acknowledged. */
	readonly keepIds?: readonly CrdtModelId[];
	/**
	 * Optional viewport protection for virtual rendering. Tombstones whose visible
	 * sibling position is inside the overscanned block window stay in the document
	 * so DOM recycling can resolve nearby anchors without a cold path lookup.
	 */
	readonly viewport?: {
		readonly rootName: string;
		readonly startBlockIndex: number;
		readonly endBlockIndex: number;
		readonly overscan?: number;
	};
}

export interface CrdtModelTombstonePruneResult {
	readonly document: CrdtModelDocument;
	readonly removed: readonly CrdtModelId[];
}

const ROOT_KIND = 'root';
const ELEMENT_KIND = 'element';

type MutableBuildState = {
	clock: number;
	items: CrdtModelItem[];
};

export function createCrdtModelDocument(clientId: string, snapshot?: model.DocumentSnapshot): CrdtModelDocument {
	const empty: CrdtModelDocument = {
		schemaVersion: CRDT_MODEL_DOCUMENT_VERSION,
		clientId,
		clock: 0,
		roots: [{ rootName: 'main', name: '$root' }],
		items: [],
	};
	if (!snapshot) return empty;

	const state: MutableBuildState = { clock: 0, items: [] };
	const roots = Object.values(snapshot.roots).map(root => {
		let after: CrdtModelId | null = null;
		for (const child of root.children) {
			const inserted = appendSnapshotNode(state, clientId, rootParent(root.rootName), after, child);
			after = inserted.at(-1)?.id ?? after;
		}
		return withoutEmptyAttributes({
			rootName: root.rootName,
			name: root.name,
			attributes: cloneAttributes(root.attributes),
		});
	});

	return normalizeCrdtModelDocument({
		schemaVersion: CRDT_MODEL_DOCUMENT_VERSION,
		clientId,
		clock: state.clock,
		roots,
		items: state.items,
		markers: cloneMarkers(snapshot.markers),
	});
}

export function forkCrdtModelDocument(document: CrdtModelDocument, clientId: string): CrdtModelDocument {
	const normalized = normalizeCrdtModelDocument(document);
	return {
		...normalized,
		clientId,
		clock: Math.max(normalized.clock, maxClock(normalized.items)),
		roots: normalized.roots.map(cloneRoot),
		items: normalized.items.map(cloneItem),
		markers: cloneMarkers(normalized.markers),
	};
}

export function insertCrdtModelNodes(
	document: CrdtModelDocument,
	position: CrdtModelPosition,
	nodes: readonly model.SerializedSnapshotNode[],
): { readonly document: CrdtModelDocument; readonly operation: CrdtModelInsertOperation } {
	const normalized = normalizeCrdtModelDocument(document);
	const resolved = resolveParentAndIndex(normalized, position);
	let clock = normalized.clock;
	let after = previousVisibleItemId(normalized, resolved.parent, resolved.index);
	const state: MutableBuildState = { clock, items: [] };
	for (const node of nodes) {
		const inserted = appendSnapshotNode(state, normalized.clientId, resolved.parent, after, node);
		after = inserted.at(-1)?.id ?? after;
	}
	clock = state.clock;
	const operation: CrdtModelInsertOperation = { type: 'insert', items: state.items.map(cloneItem) };
	return {
		document: applyCrdtModelOperation({ ...normalized, clock }, operation),
		operation,
	};
}

export function deleteCrdtModelRange(
	document: CrdtModelDocument,
	range: CrdtModelRange,
): { readonly document: CrdtModelDocument; readonly operation: CrdtModelDeleteOperation } {
	const normalized = normalizeCrdtModelDocument(document);
	const ids = idsInRange(normalized, range);
	const operation: CrdtModelDeleteOperation = { type: 'delete', ids };
	return {
		document: applyCrdtModelOperation(normalized, operation),
		operation,
	};
}

export function setCrdtModelAttributes(
	document: CrdtModelDocument,
	range: CrdtModelRange,
	attributes: CrdtModelAttributes,
	remove: readonly string[] = [],
): { readonly document: CrdtModelDocument; readonly operation: CrdtModelAttributeOperation } {
	const normalized = normalizeCrdtModelDocument(document);
	let clock = normalized.clock;
	const patches = idsInRange(normalized, range).map(id => {
		clock += 1;
		return {
			id,
			stamp: { clientId: normalized.clientId, clock },
			attributes: cloneAttributes(attributes) ?? {},
			remove: [...remove],
		};
	});
	const operation: CrdtModelAttributeOperation = { type: 'attribute', patches };
	return {
		document: applyCrdtModelOperation({ ...normalized, clock }, operation),
		operation,
	};
}

export function applyCrdtModelOperation(document: CrdtModelDocument, operation: CrdtModelOperation): CrdtModelDocument {
	const normalized = normalizeCrdtModelDocument(document);
	if (operation.type === 'insert') {
		return normalizeCrdtModelDocument({
			...normalized,
			clock: Math.max(normalized.clock, maxClock(operation.items)),
			items: mergeModelItems(normalized.items, operation.items),
		});
	}
	if (operation.type === 'delete') {
		const deleted = new Set(operation.ids.map(idKey));
		return normalizeCrdtModelDocument({
			...normalized,
			items: normalized.items.map(item =>
				deleted.has(idKey(item.id)) ? { ...cloneItem(item), deleted: true } : cloneItem(item),
			),
		});
	}
	const patches = new Map(operation.patches.map(patch => [idKey(patch.id), patch]));
	return normalizeCrdtModelDocument({
		...normalized,
		clock: Math.max(normalized.clock, maxPatchClock(operation.patches)),
		items: normalized.items.map(item => {
			const patch = patches.get(idKey(item.id));
			if (!patch) return cloneItem(item);
			return applyAttributePatch(item, patch);
		}),
	});
}

export function mergeCrdtModelDocuments(
	base: CrdtModelDocument,
	...documents: readonly CrdtModelDocument[]
): CrdtModelDocument {
	const all = [base, ...documents].map(normalizeCrdtModelDocument);
	return normalizeCrdtModelDocument({
		schemaVersion: CRDT_MODEL_DOCUMENT_VERSION,
		clientId: base.clientId,
		clock: Math.max(
			base.clock,
			...all.map(document => document.clock),
			maxClock(all.flatMap(document => document.items)),
		),
		roots: mergeRoots(all.flatMap(document => document.roots)),
		items: mergeModelItems(...all.map(document => document.items)),
		markers: cloneMarkers(lastDefined(all.map(document => document.markers)) ?? []),
	});
}

export function crdtModelToSnapshot(document: CrdtModelDocument): model.DocumentSnapshot {
	const normalized = normalizeCrdtModelDocument(document);
	const roots: Record<string, model.SerializedSnapshotRoot> = {};
	for (const root of normalized.roots) {
		roots[root.rootName] = withoutEmptySnapshotAttributes({
			__nodeType: 'rootElement',
			rootName: root.rootName,
			name: root.name,
			attributes: cloneAttributes(root.attributes) as model.SnapshotAttributes | undefined,
			children: snapshotChildrenForParent(normalized, rootParent(root.rootName)),
		});
	}
	return {
		schemaVersion: 1,
		version: 0,
		roots,
		markers: cloneMarkers(normalized.markers),
	};
}

export function createCrdtModelRelativePosition(
	document: CrdtModelDocument,
	position: CrdtModelPosition,
	bias: CrdtModelRelativePositionBias = 'after',
): CrdtModelRelativePosition {
	const normalized = normalizeCrdtModelDocument(document);
	const resolved = resolveParentAndIndex(normalized, position);
	const children = visibleChildren(normalized, resolved.parent);
	return {
		rootName: position.rootName,
		parent: cloneParentRef(resolved.parent),
		before: cloneId(children[resolved.index]?.id),
		after: cloneId(children[resolved.index - 1]?.id),
		bias,
		fallbackPath: [...position.path],
	};
}

export function resolveCrdtModelRelativePosition(
	document: CrdtModelDocument,
	relative: CrdtModelRelativePosition,
): CrdtModelPosition {
	const normalized = normalizeCrdtModelDocument(document);
	const parent =
		resolveLiveParent(normalized, relative.parent) ??
		parentFromFallback(normalized, relative.rootName, relative.fallbackPath);
	if (!parent) return { rootName: relative.rootName, path: [0] };
	const children = visibleChildren(normalized, parent);
	const beforeKey = relative.before ? idKey(relative.before) : null;
	const afterKey = relative.after ? idKey(relative.after) : null;
	let index = -1;
	if (relative.bias === 'before' && beforeKey) index = children.findIndex(item => idKey(item.id) === beforeKey);
	if (index < 0 && afterKey) {
		const afterIndex = children.findIndex(item => idKey(item.id) === afterKey);
		if (afterIndex >= 0) index = afterIndex + 1;
	}
	if (index < 0 && beforeKey) index = children.findIndex(item => idKey(item.id) === beforeKey);
	if (index < 0) index = Math.min(children.length, Math.max(0, lastPathOffset(relative.fallbackPath)));
	return positionFromParentAndIndex(normalized, parent, index, relative.rootName);
}

export function pruneCrdtModelTombstones(
	document: CrdtModelDocument,
	options: CrdtModelTombstonePruneOptions,
): CrdtModelTombstonePruneResult {
	const normalized = normalizeCrdtModelDocument(document);
	const keep = new Set((options.keepIds ?? []).map(idKey));
	for (const id of viewportProtectedTombstones(normalized, options.viewport)) keep.add(idKey(id));
	const childrenByParent = childrenMap(normalized.items);
	const prunable = new Set<string>();
	const visiting = new Set<string>();
	const canPrune = (item: CrdtModelItem): boolean => {
		const key = idKey(item.id);
		if (prunable.has(key)) return true;
		if (visiting.has(key)) return false;
		if (item.deleted !== true) return false;
		if (keep.has(key)) return false;
		if ((options.acknowledgedClocks[item.id.clientId] ?? -1) < item.id.clock) return false;
		visiting.add(key);
		for (const child of childrenByParent.get(elementParentKey(item.id)) ?? []) {
			if (!canPrune(child)) {
				visiting.delete(key);
				return false;
			}
		}
		visiting.delete(key);
		prunable.add(key);
		return true;
	};
	for (const item of normalized.items) canPrune(item);
	if (prunable.size === 0) return { document: normalized, removed: [] };

	const kept: CrdtModelItem[] = [];
	for (const [parentKey, siblings] of childrenByParent) {
		let after: CrdtModelId | null = null;
		for (const item of orderSiblings(siblings)) {
			if (prunable.has(idKey(item.id))) continue;
			kept.push({ ...cloneItem(item), after: cloneId(after) ?? null });
			after = item.id;
		}
		if (!parentKey) continue;
	}
	const removed = normalized.items.filter(item => prunable.has(idKey(item.id))).map(item => cloneId(item.id)!);
	return {
		document: normalizeCrdtModelDocument({ ...normalized, items: kept }),
		removed,
	};
}

export function visibleCrdtModelItems(document: CrdtModelDocument, parent: CrdtModelParentRef): CrdtModelItem[] {
	return visibleChildren(normalizeCrdtModelDocument(document), parent).map(cloneItem);
}

export function normalizeCrdtModelDocument(document: CrdtModelDocument): CrdtModelDocument {
	const roots = mergeRoots(document.roots);
	const items = mergeModelItems(document.items).filter(item => parentExists(roots, item.parent, document.items));
	return {
		schemaVersion: CRDT_MODEL_DOCUMENT_VERSION,
		clientId: document.clientId,
		clock: Math.max(Math.floor(document.clock), maxClock(items)),
		roots,
		items,
		markers: cloneMarkers(document.markers),
	};
}

function appendSnapshotNode(
	state: MutableBuildState,
	clientId: string,
	parent: CrdtModelParentRef,
	after: CrdtModelId | null,
	node: model.SerializedSnapshotNode,
): CrdtModelItem[] {
	if (node.__nodeType === 'text') {
		const inserted: CrdtModelTextItem[] = [];
		let previous = after;
		for (const value of [...node.data]) {
			state.clock += 1;
			const item = withoutEmptyAttributes({
				kind: 'text' as const,
				id: { clientId, clock: state.clock },
				parent: cloneParentRef(parent),
				after: cloneId(previous) ?? null,
				value,
				attributes: cloneAttributes(node.attributes),
				attributeVersions: initialAttributeVersions(node.attributes, { clientId, clock: state.clock }),
			});
			state.items.push(item);
			inserted.push(item);
			previous = item.id;
		}
		return inserted;
	}

	state.clock += 1;
	const element = withoutEmptyAttributes({
		kind: 'element' as const,
		id: { clientId, clock: state.clock },
		parent: cloneParentRef(parent),
		after: cloneId(after) ?? null,
		name: node.name,
		attributes: cloneAttributes(node.attributes),
		attributeVersions: initialAttributeVersions(node.attributes, { clientId, clock: state.clock }),
	});
	state.items.push(element);
	let childAfter: CrdtModelId | null = null;
	for (const child of node.children) {
		const inserted = appendSnapshotNode(state, clientId, elementParent(element.id), childAfter, child);
		childAfter = inserted.at(-1)?.id ?? childAfter;
	}
	return [element];
}

function idsInRange(document: CrdtModelDocument, range: CrdtModelRange): CrdtModelId[] {
	const start = resolveParentAndIndex(document, range.start);
	const end = resolveParentAndIndex(document, range.end);
	if (parentKey(start.parent) !== parentKey(end.parent)) {
		return idsInTreeRange(document, range);
	}
	const children = visibleChildren(document, start.parent);
	return children.slice(start.index, end.index).flatMap(item => idsForItemSubtree(document, item));
}

function idsInTreeRange(document: CrdtModelDocument, range: CrdtModelRange): CrdtModelId[] {
	const flat = flattenVisibleItems(document, range.start.rootName);
	const startKey = boundaryKey(document, range.start, 'start');
	const endKey = boundaryKey(document, range.end, 'end');
	const startIndex = startKey ? flat.findIndex(item => idKey(item.id) === startKey) : 0;
	const endIndex = endKey ? flat.findIndex(item => idKey(item.id) === endKey) : flat.length;
	const from = startIndex < 0 ? 0 : startIndex;
	const to = endIndex < 0 ? flat.length : endIndex;
	return flat.slice(from, Math.max(from, to)).flatMap(item => idsForItemSubtree(document, item));
}

function boundaryKey(document: CrdtModelDocument, position: CrdtModelPosition, side: 'start' | 'end'): string | null {
	const resolved = resolveParentAndIndex(document, position);
	const children = visibleChildren(document, resolved.parent);
	const item = side === 'start' ? children[resolved.index] : children[resolved.index - 1];
	return item ? idKey(item.id) : null;
}

function idsForItemSubtree(document: CrdtModelDocument, item: CrdtModelItem): CrdtModelId[] {
	const ids = [cloneId(item.id)!];
	if (item.kind === 'element') {
		for (const child of visibleChildren(document, elementParent(item.id)))
			ids.push(...idsForItemSubtree(document, child));
	}
	return ids;
}

function resolveParentAndIndex(
	document: CrdtModelDocument,
	position: CrdtModelPosition,
): { readonly parent: CrdtModelParentRef; readonly index: number } {
	const root = document.roots.find(item => item.rootName === position.rootName);
	if (!root) throw new Error(`CRDT model position points to unknown root: ${position.rootName}`);
	let parent: CrdtModelParentRef = rootParent(root.rootName);
	let children = visibleChildren(document, parent);
	if (position.path.length === 0) return { parent, index: 0 };
	for (let depth = 0; depth < position.path.length - 1; depth++) {
		const offset = Math.max(0, Math.floor(position.path[depth] ?? 0));
		const index = offsetToItemIndex(children, offset);
		const child = children[index];
		if (!child || child.kind !== 'element') break;
		parent = elementParent(child.id);
		children = visibleChildren(document, parent);
	}
	const offset = Math.max(0, Math.floor(position.path.at(-1) ?? 0));
	return { parent, index: offsetToInsertionIndex(children, offset) };
}

function positionFromParentAndIndex(
	document: CrdtModelDocument,
	parent: CrdtModelParentRef,
	index: number,
	fallbackRootName: string,
): CrdtModelPosition {
	const path: number[] = [];
	let current = parent;
	while ('elementId' in current) {
		const currentElementId = current.elementId;
		const element = document.items.find(item => idEquals(item.id, currentElementId));
		if (!element) return { rootName: fallbackRootName, path: [index] };
		const parentChildren = visibleChildren(document, element.parent);
		path.unshift(
			itemIndexToOffset(
				parentChildren,
				parentChildren.findIndex(item => idEquals(item.id, element.id)),
			),
		);
		current = element.parent;
	}
	path.push(itemIndexToOffset(visibleChildren(document, parent), index));
	return { rootName: current.rootName, path };
}

function parentFromFallback(
	document: CrdtModelDocument,
	rootName: string,
	path: readonly number[],
): CrdtModelParentRef | null {
	try {
		return resolveParentAndIndex(document, { rootName, path }).parent;
	} catch {
		return document.roots.some(root => root.rootName === rootName) ? rootParent(rootName) : null;
	}
}

function resolveLiveParent(document: CrdtModelDocument, parent: CrdtModelParentRef): CrdtModelParentRef | null {
	if ('rootName' in parent) return document.roots.some(root => root.rootName === parent.rootName) ? parent : null;
	const item = document.items.find(candidate => idEquals(candidate.id, parent.elementId));
	return item && item.kind === 'element' && item.deleted !== true ? parent : null;
}

function previousVisibleItemId(
	document: CrdtModelDocument,
	parent: CrdtModelParentRef,
	index: number,
): CrdtModelId | null {
	const previous = visibleChildren(document, parent)[index - 1];
	return cloneId(previous?.id) ?? null;
}

function visibleChildren(document: CrdtModelDocument, parent: CrdtModelParentRef): CrdtModelItem[] {
	return orderSiblings(document.items.filter(item => parentKey(item.parent) === parentKey(parent))).filter(
		item => item.deleted !== true,
	);
}

function snapshotChildrenForParent(
	document: CrdtModelDocument,
	parent: CrdtModelParentRef,
): model.SerializedSnapshotNode[] {
	const out: model.SerializedSnapshotNode[] = [];
	for (const item of visibleChildren(document, parent)) {
		if (item.kind === 'text') {
			const previous = out.at(-1);
			if (
				previous?.__nodeType === 'text' &&
				attributesEqual(previous.attributes, item.attributes as model.SnapshotAttributes | undefined)
			) {
				out[out.length - 1] = withoutEmptySnapshotAttributes({
					__nodeType: 'text',
					data: previous.data + item.value,
					attributes: cloneAttributes(previous.attributes) as model.SnapshotAttributes | undefined,
				});
			} else {
				out.push(
					withoutEmptySnapshotAttributes({
						__nodeType: 'text',
						data: item.value,
						attributes: cloneAttributes(item.attributes) as model.SnapshotAttributes | undefined,
					}),
				);
			}
			continue;
		}
		out.push(
			withoutEmptySnapshotAttributes({
				__nodeType: 'element',
				name: item.name,
				attributes: cloneAttributes(item.attributes) as model.SnapshotAttributes | undefined,
				children: snapshotChildrenForParent(document, elementParent(item.id)),
			}),
		);
	}
	return out;
}

function applyAttributePatch(item: CrdtModelItem, patch: CrdtModelAttributePatch): CrdtModelItem {
	const attributes = { ...(item.attributes ?? {}) } as CrdtModelAttributes;
	const attributeVersions: Record<string, CrdtModelId> = {
		...(cloneAttributeVersions(item.attributeVersions) ?? {}),
	};
	for (const key of patch.remove ?? []) {
		const current = attributeVersions[key];
		if (!current || compareIds(patch.stamp, current) > 0) {
			delete attributes[key];
			attributeVersions[key] = cloneId(patch.stamp)!;
		}
	}
	for (const [key, value] of Object.entries(patch.attributes)) {
		const current = attributeVersions[key];
		if (!current || compareIds(patch.stamp, current) > 0) {
			attributes[key] = value;
			attributeVersions[key] = cloneId(patch.stamp)!;
		}
	}
	return withoutEmptyAttributes({ ...cloneItem(item), attributes, attributeVersions });
}

function mergeAttributes(
	a: CrdtModelItem,
	b: CrdtModelItem,
): { readonly attributes?: CrdtModelAttributes; readonly attributeVersions?: Readonly<Record<string, CrdtModelId>> } {
	const attributes: CrdtModelAttributes = {};
	const versions: Record<string, CrdtModelId> = {};
	const keys = new Set([
		...Object.keys(a.attributes ?? {}),
		...Object.keys(b.attributes ?? {}),
		...Object.keys(a.attributeVersions ?? {}),
		...Object.keys(b.attributeVersions ?? {}),
	]);
	for (const key of keys) {
		const versionA = a.attributeVersions?.[key] ?? a.id;
		const versionB = b.attributeVersions?.[key] ?? b.id;
		const winner = compareIds(versionA, versionB) >= 0 ? a : b;
		const version = compareIds(versionA, versionB) >= 0 ? versionA : versionB;
		versions[key] = cloneId(version)!;
		if (Object.prototype.hasOwnProperty.call(winner.attributes ?? {}, key)) {
			attributes[key] = cloneAttributes(winner.attributes)?.[key] as CrdtModelJsonValue;
		}
	}
	return {
		attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
		attributeVersions: Object.keys(versions).length > 0 ? versions : undefined,
	};
}

function initialAttributeVersions(
	attributes: model.SnapshotAttributes | CrdtModelAttributes | undefined,
	stamp: CrdtModelId,
): Readonly<Record<string, CrdtModelId>> | undefined {
	if (!attributes || Object.keys(attributes).length === 0) return undefined;
	return Object.fromEntries(Object.keys(attributes).map(key => [key, cloneId(stamp)!]));
}

function maxPatchClock(patches: readonly CrdtModelAttributePatch[]): number {
	return patches.reduce((max, patch) => Math.max(max, patch.stamp.clock), 0);
}

function compareIds(a: CrdtModelId, b: CrdtModelId): number {
	const clock = a.clock - b.clock;
	if (clock !== 0) return clock;
	return a.clientId.localeCompare(b.clientId);
}

function cloneAttributeVersions(
	versions: Readonly<Record<string, CrdtModelId>> | undefined,
): Readonly<Record<string, CrdtModelId>> | undefined {
	if (!versions) return undefined;
	return Object.fromEntries(Object.entries(versions).map(([key, value]) => [key, cloneId(value)!]));
}

function mergeModelItems(...sets: readonly (readonly CrdtModelItem[])[]): CrdtModelItem[] {
	const byId = new Map<string, CrdtModelItem>();
	for (const item of sets.flat()) {
		const key = idKey(item.id);
		const existing = byId.get(key);
		byId.set(key, existing ? mergeItem(existing, item) : cloneItem(item));
	}
	return orderAllItems([...byId.values()]);
}

function mergeItem(a: CrdtModelItem, b: CrdtModelItem): CrdtModelItem {
	const base = compareItemPayload(a, b) >= 0 ? a : b;
	const mergedAttributes = mergeAttributes(a, b);
	return withoutEmptyAttributes({
		...cloneItem(base),
		deleted: a.deleted === true || b.deleted === true ? true : undefined,
		attributes: mergedAttributes.attributes,
		attributeVersions: mergedAttributes.attributeVersions,
	});
}

function mergeRoots(roots: readonly CrdtModelRoot[]): CrdtModelRoot[] {
	const byName = new Map<string, CrdtModelRoot>();
	for (const root of roots) {
		const existing = byName.get(root.rootName);
		byName.set(
			root.rootName,
			withoutEmptyAttributes({
				rootName: root.rootName,
				name: existing?.name ?? root.name,
				attributes: { ...(existing?.attributes ?? {}), ...(root.attributes ?? {}) },
			}),
		);
	}
	return [...byName.values()].sort((a, b) => a.rootName.localeCompare(b.rootName));
}

function orderAllItems(items: readonly CrdtModelItem[]): CrdtModelItem[] {
	const grouped = childrenMap(items);
	const out: CrdtModelItem[] = [];
	const visit = (parent: CrdtModelParentRef): void => {
		for (const item of orderSiblings(grouped.get(parentKey(parent)) ?? [])) {
			out.push(cloneItem(item));
			if (item.kind === 'element') visit(elementParent(item.id));
		}
	};
	const roots = new Set<string>();
	for (const item of items) if ('rootName' in item.parent) roots.add(item.parent.rootName);
	for (const rootName of [...roots].sort((a, b) => a.localeCompare(b))) visit(rootParent(rootName));
	for (const item of [...items].sort(compareItemPayload)) {
		if (!out.some(candidate => idEquals(candidate.id, item.id))) out.push(cloneItem(item));
	}
	return out;
}

function childrenMap(items: readonly CrdtModelItem[]): Map<string, CrdtModelItem[]> {
	const grouped = new Map<string, CrdtModelItem[]>();
	for (const item of items) {
		const key = parentKey(item.parent);
		const siblings = grouped.get(key) ?? [];
		siblings.push(item);
		grouped.set(key, siblings);
	}
	return grouped;
}

function orderSiblings(items: readonly CrdtModelItem[]): CrdtModelItem[] {
	const byId = new Map(items.map(item => [idKey(item.id), cloneItem(item)]));
	const children = new Map<string, CrdtModelItem[]>();
	for (const item of byId.values()) {
		const key = item.after ? idKey(item.after) : '__root__';
		const group = children.get(key) ?? [];
		group.push(item);
		children.set(key, group);
	}
	for (const group of children.values()) group.sort(compareItemPayload);
	const ordered: CrdtModelItem[] = [];
	const visit = (afterKey: string): void => {
		for (const item of children.get(afterKey) ?? []) {
			ordered.push(cloneItem(item));
			visit(idKey(item.id));
		}
	};
	visit('__root__');
	for (const item of [...byId.values()].sort(compareItemPayload)) {
		if (!ordered.some(candidate => idEquals(candidate.id, item.id))) ordered.push(cloneItem(item));
	}
	return ordered;
}

function flattenVisibleItems(document: CrdtModelDocument, rootName: string): CrdtModelItem[] {
	const out: CrdtModelItem[] = [];
	const visit = (parent: CrdtModelParentRef): void => {
		for (const item of visibleChildren(document, parent)) {
			out.push(item);
			if (item.kind === 'element') visit(elementParent(item.id));
		}
	};
	visit(rootParent(rootName));
	return out;
}

function viewportProtectedTombstones(
	document: CrdtModelDocument,
	viewport: CrdtModelTombstonePruneOptions['viewport'],
): CrdtModelId[] {
	if (!viewport) return [];
	const start = Math.max(0, viewport.startBlockIndex - (viewport.overscan ?? 0));
	const end = Math.max(start, viewport.endBlockIndex + (viewport.overscan ?? 0));
	const children = orderSiblings(
		document.items.filter(item => parentKey(item.parent) === parentKey(rootParent(viewport.rootName))),
	);
	return children
		.map((item, index) => ({ item, index }))
		.filter(({ item, index }) => item.deleted === true && index >= start && index <= end)
		.map(({ item }) => cloneId(item.id)!);
}

function offsetToInsertionIndex(children: readonly CrdtModelItem[], offset: number): number {
	if (offset <= 0) return 0;
	let acc = 0;
	for (let index = 0; index < children.length; index++) {
		const next = acc + itemOffsetSize(children[index]!);
		if (offset <= acc) return index;
		if (offset < next) return index;
		if (offset === next) return index + 1;
		acc = next;
	}
	return children.length;
}

function offsetToItemIndex(children: readonly CrdtModelItem[], offset: number): number {
	if (offset <= 0) return 0;
	let acc = 0;
	for (let index = 0; index < children.length; index++) {
		const next = acc + itemOffsetSize(children[index]!);
		if (offset < next) return index;
		acc = next;
	}
	return Math.max(0, children.length - 1);
}

function itemIndexToOffset(children: readonly CrdtModelItem[], index: number): number {
	let offset = 0;
	for (let i = 0; i < Math.min(index, children.length); i++) offset += itemOffsetSize(children[i]!);
	return offset;
}

function itemOffsetSize(_item: CrdtModelItem): number {
	return 1;
}

function parentExists(
	roots: readonly CrdtModelRoot[],
	parent: CrdtModelParentRef,
	items: readonly CrdtModelItem[],
): boolean {
	if ('rootName' in parent) return roots.some(root => root.rootName === parent.rootName);
	return items.some(item => item.kind === 'element' && idEquals(item.id, parent.elementId));
}

function compareItemPayload(a: CrdtModelItem, b: CrdtModelItem): number {
	const client = b.id.clientId.localeCompare(a.id.clientId);
	if (client !== 0) return client;
	return b.id.clock - a.id.clock;
}

function maxClock(items: readonly CrdtModelItem[]): number {
	return items.reduce(
		(max, item) =>
			Math.max(max, item.id.clock, ...Object.values(item.attributeVersions ?? {}).map(version => version.clock)),
		0,
	);
}

function lastPathOffset(path: readonly number[]): number {
	return Math.max(0, Math.floor(path.at(-1) ?? 0));
}

function rootParent(rootName: string): CrdtModelRootRef {
	return { rootName };
}

function elementParent(elementId: CrdtModelId): CrdtModelElementRef {
	return { elementId: cloneId(elementId)! };
}

function parentKey(parent: CrdtModelParentRef): string {
	return 'rootName' in parent ? `${ROOT_KIND}:${parent.rootName}` : elementParentKey(parent.elementId);
}

function elementParentKey(id: CrdtModelId): string {
	return `${ELEMENT_KIND}:${idKey(id)}`;
}

function idKey(id: CrdtModelId): string {
	return `${id.clientId}:${id.clock}`;
}

function idEquals(a: CrdtModelId, b: CrdtModelId): boolean {
	return a.clientId === b.clientId && a.clock === b.clock;
}

function cloneId(id: CrdtModelId | undefined | null): CrdtModelId | undefined {
	return id ? { clientId: id.clientId, clock: id.clock } : undefined;
}

function cloneParentRef(parent: CrdtModelParentRef): CrdtModelParentRef {
	return 'rootName' in parent ? { rootName: parent.rootName } : { elementId: cloneId(parent.elementId)! };
}

function cloneRoot(root: CrdtModelRoot): CrdtModelRoot {
	return withoutEmptyAttributes({
		rootName: root.rootName,
		name: root.name,
		attributes: cloneAttributes(root.attributes),
	});
}

function cloneItem<T extends CrdtModelItem>(item: T): T {
	const base = {
		...item,
		id: cloneId(item.id)!,
		parent: cloneParentRef(item.parent),
		after: cloneId(item.after) ?? null,
		attributes: cloneAttributes(item.attributes),
		attributeVersions: cloneAttributeVersions(item.attributeVersions),
		deleted: item.deleted === true ? true : undefined,
	};
	return withoutEmptyAttributes(base) as T;
}

function cloneAttributes<T extends CrdtModelAttributes | model.SnapshotAttributes | undefined>(attributes: T): T {
	if (!attributes) return undefined as T;
	return JSON.parse(JSON.stringify(attributes)) as T;
}

function cloneMarkers(
	markers: readonly model.SerializedSnapshotMarker[] | undefined,
): model.SerializedSnapshotMarker[] {
	return markers ? (JSON.parse(JSON.stringify(markers)) as model.SerializedSnapshotMarker[]) : [];
}

function attributesEqual(a: model.SnapshotAttributes | undefined, b: model.SnapshotAttributes | undefined): boolean {
	return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

function withoutEmptyAttributes<T extends { readonly attributes?: CrdtModelAttributes | undefined }>(value: T): T {
	if (!value.attributes || Object.keys(value.attributes).length === 0) {
		const copy = { ...value } as { attributes?: CrdtModelAttributes };
		delete copy.attributes;
		return copy as T;
	}
	return value;
}

function withoutEmptySnapshotAttributes<T extends { readonly attributes?: model.SnapshotAttributes | undefined }>(
	value: T,
): T {
	if (!value.attributes || Object.keys(value.attributes).length === 0) {
		const copy = { ...value } as { attributes?: model.SnapshotAttributes };
		delete copy.attributes;
		return copy as T;
	}
	return value;
}

function lastDefined<T>(items: readonly (T | undefined)[]): T | undefined {
	for (let index = items.length - 1; index >= 0; index--) {
		if (items[index] !== undefined) return items[index];
	}
	return undefined;
}
