// SPDX-License-Identifier: MIT

import type { CrdtModelDocument, CrdtModelOperation, CrdtTextDocument, CrdtTextOperation } from '../crdt/index.js';

export interface OfflineEditorSnapshot {
	readonly documentId: string;
	readonly html: string;
	readonly updatedAt: string;
	readonly crdt?: CrdtTextDocument | CrdtModelDocument;
	readonly queuedOperations?: readonly (CrdtTextOperation | CrdtModelOperation)[];
}

export interface OfflineEditorStore {
	save(snapshot: OfflineEditorSnapshot): Promise<void>;
	load(documentId: string): Promise<OfflineEditorSnapshot | null>;
	list(): Promise<readonly OfflineEditorSnapshot[]>;
	remove(documentId: string): Promise<void>;
	clear(): Promise<void>;
}

export function createMemoryOfflineEditorStore(seed: readonly OfflineEditorSnapshot[] = []): OfflineEditorStore {
	const snapshots = new Map(seed.map(snapshot => [snapshot.documentId, cloneSnapshot(snapshot)]));
	return {
		async save(snapshot) {
			snapshots.set(snapshot.documentId, cloneSnapshot(snapshot));
		},
		async load(documentId) {
			const snapshot = snapshots.get(documentId);
			return snapshot ? cloneSnapshot(snapshot) : null;
		},
		async list() {
			return [...snapshots.values()].map(cloneSnapshot).sort((a, b) => a.documentId.localeCompare(b.documentId));
		},
		async remove(documentId) {
			snapshots.delete(documentId);
		},
		async clear() {
			snapshots.clear();
		},
	};
}

export interface IndexedDbOfflineEditorStoreOptions {
	readonly dbName?: string;
	readonly storeName?: string;
	readonly indexedDB?: IDBFactory;
}

export function createIndexedDbOfflineEditorStore(
	options: IndexedDbOfflineEditorStoreOptions = {},
): OfflineEditorStore {
	const dbName = options.dbName ?? 'editor-clone-offline-editor';
	const storeName = options.storeName ?? 'snapshots';
	const indexedDb = options.indexedDB ?? globalThis.indexedDB;
	if (!indexedDb) throw new Error('IndexedDB is not available in this environment');

	const withStore = async <T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void) => {
		const db = await openDb(indexedDb, dbName, storeName);
		try {
			const transaction = db.transaction(storeName, mode);
			const store = transaction.objectStore(storeName);
			const request = fn(store);
			const result = request ? await promisifyRequest(request) : undefined;
			await promisifyTransaction(transaction);
			return result as T;
		} finally {
			db.close();
		}
	};

	return {
		async save(snapshot) {
			await withStore('readwrite', store => store.put(cloneSnapshot(snapshot)));
		},
		async load(documentId) {
			const result = await withStore<OfflineEditorSnapshot | undefined>('readonly', store =>
				store.get(documentId),
			);
			return result ? cloneSnapshot(result) : null;
		},
		async list() {
			const result = await withStore<OfflineEditorSnapshot[]>('readonly', store => store.getAll());
			return (result ?? []).map(cloneSnapshot).sort((a, b) => a.documentId.localeCompare(b.documentId));
		},
		async remove(documentId) {
			await withStore('readwrite', store => store.delete(documentId));
		},
		async clear() {
			await withStore('readwrite', store => store.clear());
		},
	};
}

function openDb(indexedDb: IDBFactory, dbName: string, storeName: string): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDb.open(dbName, 1);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(storeName)) {
				db.createObjectStore(storeName, { keyPath: 'documentId' });
			}
		};
		request.onerror = () => reject(request.error ?? new Error(`Failed to open IndexedDB database ${dbName}`));
		request.onsuccess = () => resolve(request.result);
	});
}

function promisifyRequest<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
		request.onsuccess = () => resolve(request.result);
	});
}

function promisifyTransaction(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		transaction.oncomplete = () => resolve();
		transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
		transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
	});
}

function cloneSnapshot(snapshot: OfflineEditorSnapshot): OfflineEditorSnapshot {
	return structuredCloneIfAvailable(snapshot);
}

function structuredCloneIfAvailable<T>(value: T): T {
	if (typeof structuredClone === 'function') return structuredClone(value) as T;
	return JSON.parse(JSON.stringify(value)) as T;
}
