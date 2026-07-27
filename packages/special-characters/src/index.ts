// SPDX-License-Identifier: MIT

export { default as SpecialCharacters } from './specialcharacters.js';
export { default as SpecialCharactersEditing } from './specialcharactersediting.js';
export { default as SpecialCharactersUI } from './specialcharactersui.js';
export { default as SpecialCharactersCommand } from './specialcharacterscommand.js';
export { DEFAULT_SPECIAL_CHARACTER_SETS, SPECIAL_CHARACTERS_COMMAND } from './charactersets.js';
export type { SpecialCharacterSet } from './charactersets.js';
export { readSpecialCharacterSets, readSpecialCharactersConfig, isSpecialCharactersEnabled } from './config.js';
export type { SpecialCharactersConfig } from './config.js';
export type { SpecialCharactersCommandExecuteOptions } from './specialcharacterscommand.js';
