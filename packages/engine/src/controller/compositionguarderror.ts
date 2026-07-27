// SPDX-License-Identifier: MIT

/**
 * Thrown when a data-pipeline operation is rejected because the bound
 * editing view is in an active IME composition session.
 */
export class CompositionGuardError extends Error {
	readonly operation: 'set' | 'get' | 'execute';

	constructor(operation: 'set' | 'get' | 'execute') {
		const messages: Record<typeof operation, string> = {
			set: 'DataController.set() must not run during IME composition',
			get: 'DataController.get() must not run during IME composition',
			execute: 'Editor.execute() must not run during IME composition',
		};
		super(messages[operation]);
		this.name = 'CompositionGuardError';
		this.operation = operation;
	}
}
