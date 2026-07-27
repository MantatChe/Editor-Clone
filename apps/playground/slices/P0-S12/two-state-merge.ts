// SPDX-License-Identifier: MIT

import { ClassicEditor } from '@editor-clone/classic-editor/runtime';
import { model } from '@editor-clone/engine';

type Operation = model.operation.Operation;
const { transform, OperationFactory } = model.operation;

interface MergeState {
	readonly editor: ClassicEditor;
	readonly clientId: 'A' | 'B';
	pendingOps: Operation[];
	versionAtLastSync: number;
}

function transit(op: Operation, targetDoc: model.Document): Operation | null {
	try {
		return OperationFactory.fromJSON(op.toJSON(), targetDoc);
	} catch {
		return null;
	}
}

function mergeInto(
	target: MergeState,
	remoteOps: readonly Operation[],
	localOps: readonly Operation[],
	ctxStrongForIncoming: boolean,
): void {
	for (const peerOp of remoteOps) {
		const transited = transit(peerOp, target.editor.model);
		if (!transited) continue;
		let current: Operation[] = [transited];
		for (const localOp of localOps) {
			const next: Operation[] = [];
			for (const c of current) {
				next.push(...transform(c, localOp, { aIsStrong: ctxStrongForIncoming }));
			}
			current = next;
		}
		target.editor.model.change(writer => {
			for (const op of current) {
				writer.applyOperation(op);
			}
		});
	}
}

const elA = document.querySelector('#editor-a');
const elB = document.querySelector('#editor-b');
if (!(elA instanceof HTMLElement) || !(elB instanceof HTMLElement)) {
	throw new Error('Missing editor containers');
}

const editorA = await ClassicEditor.create(elA, { initialData: '<p>Hello</p>' });
const editorB = await ClassicEditor.create(elB, { initialData: '<p>Hello</p>' });

const debugWindow = window as Window & { editorA?: typeof editorA; editorB?: typeof editorB };
Object.defineProperty(debugWindow, 'editorA', { value: editorA, configurable: true, writable: true });
Object.defineProperty(debugWindow, 'editorB', { value: editorB, configurable: true, writable: true });

const stateA: MergeState = { editor: editorA, clientId: 'A', pendingOps: [], versionAtLastSync: 0 };
const stateB: MergeState = { editor: editorB, clientId: 'B', pendingOps: [], versionAtLastSync: 0 };

function trackOps(state: MergeState): void {
	state.editor.model.on('change:data', (_evt, payload: model.ChangeDataPayload) => {
		state.pendingOps.push(...payload.operations);
	});
}

trackOps(stateA);
trackOps(stateB);

function snapshot(doc: model.Document): string {
	return JSON.stringify(doc.getRoot()!.toJSON());
}

document.querySelector('#merge-btn')?.addEventListener('click', () => {
	const localA = [...stateA.pendingOps];
	const localB = [...stateB.pendingOps];

	mergeInto(stateA, localB, localA, false);
	mergeInto(stateB, localA, localB, true);

	stateA.pendingOps = [];
	stateB.pendingOps = [];

	const aJson = snapshot(stateA.editor.model);
	const bJson = snapshot(stateB.editor.model);
	const status = document.querySelector('#merge-status');
	if (aJson === bJson) {
		if (status) status.textContent = 'Merge converged — Model JSON identical.';
	} else if (status) {
		status.textContent = 'Merge failed — states diverged.';
	}
});
