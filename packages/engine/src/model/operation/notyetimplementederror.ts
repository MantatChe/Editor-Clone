// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';

export class NotYetImplementedError extends EditorCloneError {
	constructor(typeA: string, typeB: string) {
		super(`OT transform(${typeA}, ${typeB}) is not yet implemented`);
	}
}
