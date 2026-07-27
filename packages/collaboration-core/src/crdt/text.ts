// SPDX-License-Identifier: MIT

export interface CrdtTextId {
	readonly clientId: string;
	readonly clock: number;
}

export interface CrdtTextAtom {
	readonly id: CrdtTextId;
	readonly after: CrdtTextId | null;
	readonly value: string;
	readonly deleted?: boolean;
}

export interface CrdtTextDocument {
	readonly clientId: string;
	readonly clock: number;
	readonly atoms: readonly CrdtTextAtom[];
}

export interface CrdtTextInsertOperation {
	readonly type: 'insert';
	readonly atoms: readonly CrdtTextAtom[];
}

export interface CrdtTextDeleteOperation {
	readonly type: 'delete';
	readonly ids: readonly CrdtTextId[];
}

export type CrdtTextOperation = CrdtTextInsertOperation | CrdtTextDeleteOperation;

const ROOT_KEY = '__root__';

export function createCrdtTextDocument(clientId: string, initialText = ''): CrdtTextDocument {
	const empty: CrdtTextDocument = { clientId, clock: 0, atoms: [] };
	return initialText ? insertCrdtText(empty, 0, initialText).document : empty;
}

export function forkCrdtTextDocument(document: CrdtTextDocument, clientId: string): CrdtTextDocument {
	return normalizeDocument({
		clientId,
		clock: maxClockForClient(document.atoms, clientId),
		atoms: document.atoms.map(cloneAtom),
	});
}

export function insertCrdtText(
	document: CrdtTextDocument,
	index: number,
	text: string,
): { readonly document: CrdtTextDocument; readonly operation: CrdtTextInsertOperation } {
	const normalized = normalizeDocument(document);
	const visible = visibleAtoms(normalized);
	const safeIndex = clampIndex(index, visible.length);
	let after = safeIndex === 0 ? null : visible[safeIndex - 1]!.id;
	let clock = normalized.clock;
	const atoms: CrdtTextAtom[] = [];
	for (const value of [...text]) {
		clock += 1;
		const atom: CrdtTextAtom = {
			id: { clientId: normalized.clientId, clock },
			after: after ? cloneId(after) : null,
			value,
		};
		atoms.push(atom);
		after = atom.id;
	}
	const operation: CrdtTextInsertOperation = { type: 'insert', atoms };
	return {
		document: applyCrdtTextOperation({ ...normalized, clock }, operation),
		operation,
	};
}

export function deleteCrdtText(
	document: CrdtTextDocument,
	index: number,
	count: number,
): { readonly document: CrdtTextDocument; readonly operation: CrdtTextDeleteOperation } {
	const normalized = normalizeDocument(document);
	const visible = visibleAtoms(normalized);
	const safeIndex = clampIndex(index, visible.length);
	const safeCount = Math.max(0, Math.floor(count));
	const ids = visible.slice(safeIndex, safeIndex + safeCount).map(atom => cloneId(atom.id));
	const operation: CrdtTextDeleteOperation = { type: 'delete', ids };
	return {
		document: applyCrdtTextOperation(normalized, operation),
		operation,
	};
}

export function applyCrdtTextOperation(document: CrdtTextDocument, operation: CrdtTextOperation): CrdtTextDocument {
	const normalized = normalizeDocument(document);
	if (operation.type === 'insert') {
		const merged = mergeAtoms(normalized.atoms, operation.atoms);
		return normalizeDocument({
			clientId: normalized.clientId,
			clock: Math.max(normalized.clock, maxClockForClient(operation.atoms, normalized.clientId)),
			atoms: merged,
		});
	}
	const deleted = new Set(operation.ids.map(idKey));
	return normalizeDocument({
		...normalized,
		atoms: normalized.atoms.map(atom =>
			deleted.has(idKey(atom.id)) ? { ...atom, deleted: true } : cloneAtom(atom),
		),
	});
}

export function mergeCrdtTextDocuments(
	base: CrdtTextDocument,
	...documents: readonly CrdtTextDocument[]
): CrdtTextDocument {
	const all = [base, ...documents].map(normalizeDocument);
	return normalizeDocument({
		clientId: base.clientId,
		clock: Math.max(
			base.clock,
			maxClockForClient(
				all.flatMap(doc => doc.atoms),
				base.clientId,
			),
		),
		atoms: mergeAtoms(...all.map(doc => doc.atoms)),
	});
}

export function getCrdtText(document: CrdtTextDocument): string {
	return visibleAtoms(normalizeDocument(document))
		.map(atom => atom.value)
		.join('');
}

export function visibleAtoms(document: CrdtTextDocument): CrdtTextAtom[] {
	return orderAtoms(document.atoms).filter(atom => atom.deleted !== true);
}

function normalizeDocument(document: CrdtTextDocument): CrdtTextDocument {
	const atoms = mergeAtoms(document.atoms);
	return {
		clientId: document.clientId,
		clock: Math.max(Math.floor(document.clock), maxClockForClient(atoms, document.clientId)),
		atoms,
	};
}

function mergeAtoms(...sets: readonly (readonly CrdtTextAtom[])[]): CrdtTextAtom[] {
	const byId = new Map<string, CrdtTextAtom>();
	for (const atom of sets.flat()) {
		const key = idKey(atom.id);
		const existing = byId.get(key);
		byId.set(
			key,
			existing ? { ...existing, deleted: existing.deleted === true || atom.deleted === true } : cloneAtom(atom),
		);
	}
	return orderAtoms([...byId.values()]);
}

function orderAtoms(atoms: readonly CrdtTextAtom[]): CrdtTextAtom[] {
	const byId = new Map(atoms.map(atom => [idKey(atom.id), cloneAtom(atom)]));
	const children = new Map<string, CrdtTextAtom[]>();
	for (const atom of byId.values()) {
		const afterKey = atom.after ? idKey(atom.after) : ROOT_KEY;
		const group = children.get(afterKey) ?? [];
		group.push(atom);
		children.set(afterKey, group);
	}
	for (const group of children.values()) group.sort(compareAtomIdDescending);
	const ordered: CrdtTextAtom[] = [];
	const visit = (afterKey: string): void => {
		for (const atom of children.get(afterKey) ?? []) {
			ordered.push(cloneAtom(atom));
			visit(idKey(atom.id));
		}
	};
	visit(ROOT_KEY);
	for (const atom of [...byId.values()].sort(compareAtomIdDescending)) {
		if (!ordered.some(item => idKey(item.id) === idKey(atom.id))) ordered.push(cloneAtom(atom));
	}
	return ordered;
}

function compareAtomIdDescending(a: CrdtTextAtom, b: CrdtTextAtom): number {
	const client = b.id.clientId.localeCompare(a.id.clientId);
	if (client !== 0) return client;
	return b.id.clock - a.id.clock;
}

function maxClockForClient(atoms: readonly CrdtTextAtom[], clientId: string): number {
	return atoms.reduce((max, atom) => (atom.id.clientId === clientId ? Math.max(max, atom.id.clock) : max), 0);
}

function clampIndex(index: number, length: number): number {
	return Math.max(0, Math.min(length, Math.floor(Number.isFinite(index) ? index : length)));
}

function idKey(id: CrdtTextId): string {
	return `${id.clientId}:${id.clock}`;
}

function cloneId(id: CrdtTextId): CrdtTextId {
	return { clientId: id.clientId, clock: id.clock };
}

function cloneAtom(atom: CrdtTextAtom): CrdtTextAtom {
	return {
		id: cloneId(atom.id),
		after: atom.after ? cloneId(atom.after) : null,
		value: atom.value,
		deleted: atom.deleted === true ? true : undefined,
	};
}
