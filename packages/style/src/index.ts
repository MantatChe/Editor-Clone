// SPDX-License-Identifier: MIT

export { default as Style } from './style.js';
export { default as StyleEditing } from './styleediting.js';
export { default as StyleUI } from './styleui.js';
export { default as StyleCommand, type StyleCommandExecuteOptions, getActiveDefinitionName } from './stylecommand.js';
export { default as StyleDropdownView } from './styledropdownview.js';
export {
	DEFAULT_STYLE_DEFINITIONS,
	getDefinitionByName,
	getManagedClasses,
	getMatchingDefinitionsForElement,
	normalizeStyleDefinitions,
	normalizeStyleValue,
	readStyleDefinitions,
	type RawStyleDefinition,
	type StyleDefinition,
} from './styleconfig.js';
export {
	addClasses,
	classesToString,
	includesAllClasses,
	normalizeClassList,
	removeClasses,
	replaceClasses,
} from './styleutils.js';
export {
	getSelectedStyleBlocks,
	modelNameForViewElementName,
	viewElementNameForModelBlock,
} from './styleblockutils.js';
export { readHtmlClassesFromViewElement, writeHtmlClassesToViewElement } from './styleconversion.js';
export {
	getStyleImportCssDiagnostics,
	importStyleDefinitionsFromCss,
	resolveImportedStyleDefinitions,
	type ImportedStyleResolution,
	type StyleImportCssConfig,
	type StyleImportCssDiagnostics,
} from './styleimportcss.js';
export { DEFAULT_STYLE_VALUE, HTML_CLASSES_ATTRIBUTE } from './constants.js';
