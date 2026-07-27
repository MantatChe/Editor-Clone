// SPDX-License-Identifier: MIT

export { default as Typing, type TypingInputMode } from './typing.js';
export { default as InputCommand, type InputCommandOptions } from './inputcommand.js';
export { deleteGraphemeBackward, deleteGraphemeForward } from './deleteutils.js';
export {
	isTypingInputProbesEnabled,
	resetTypingInputProbeSink,
	setTypingInputProbeSink,
	typingInputProbe,
	type TypingInputProbeSink,
} from './inputprobe.js';
export {
	type InsertionAttributeOptions,
	findLastTextPosition,
	getInsertionAttributes,
	insertTextAtSelection,
} from './insertutils.js';
