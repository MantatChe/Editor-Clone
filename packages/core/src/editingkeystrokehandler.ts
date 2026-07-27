// SPDX-License-Identifier: MIT

import { KeystrokeHandler, priorities, type KeystrokeHandlerOptions } from '@editor-clone/utils';
import type Editor from './editor.js';

export interface CommandKeystrokeDefinition {
	readonly commandName: string;
	readonly args?: readonly unknown[];
}

type KeystrokeCallback = (event: KeyboardEvent, cancel: () => void) => boolean | void;
type KeystrokeCommandCallback = string | CommandKeystrokeDefinition;

/**
 * Editor-aware keystroke handler that can dispatch registered commands.
 *
 * Bindings are matched in descending `KeystrokeHandlerOptions.priority`
 * order. IME composition events (`isComposing`, `key === "Process"`, or
 * legacy IME key code 229 when no standards-based key is available) are
 * short-circuited before dispatch.
 *
 * @see https://w3c.github.io/uievents/#events-keyboard-event-order
 */
export default class EditingKeystrokeHandler extends KeystrokeHandler {
	private readonly _editor: Editor;

	constructor(editor: Editor) {
		super();
		this._editor = editor;
	}

	override set(keystroke: string, callback: KeystrokeCallback, options?: KeystrokeHandlerOptions): void;
	override set(keystroke: string, commandName: string, options?: KeystrokeHandlerOptions): void;
	override set(keystroke: string, definition: CommandKeystrokeDefinition, options?: KeystrokeHandlerOptions): void;
	override set(
		keystroke: string,
		callbackOrDefinition: KeystrokeCallback | KeystrokeCommandCallback,
		options?: KeystrokeHandlerOptions,
	): void {
		if (typeof callbackOrDefinition === 'function') {
			super.set(keystroke, callbackOrDefinition, options);
			return;
		}

		const { commandName, args = [] } =
			typeof callbackOrDefinition === 'string'
				? { commandName: callbackOrDefinition, args: [] }
				: callbackOrDefinition;
		super.set(
			keystroke,
			(event, cancel) => {
				const command = this._editor.commands.get(commandName);
				if (!command?.isEnabled) return false;
				this._editor.execute(commandName, ...args);
				cancel();
				return true;
			},
			{ priority: priorities.highest, ...options },
		);
	}
}
