// SPDX-License-Identifier: MIT

export { default as Plugin } from './plugin.js';
export type { PluginConstructor } from './plugin.js';
export { default as PluginCollection } from './plugincollection.js';
export { default as Command } from './command.js';
export { default as MultiCommand } from './multicommand.js';
export { default as CommandCollection } from './commandcollection.js';
export { default as Config } from './config.js';
export { default as Editor } from './editor.js';
export type { EditorConfig, EditorCreateConfig, EditorSetDataOptions } from './editor.js';
export { default as Formatter } from './formatter.js';
export type {
	FormatChangedCallback,
	FormatChangedEvent,
	FormatChangedOptions,
	FormatChangedSource,
	FormatChangedUnsubscribe,
	FormatChangesCallback,
} from './formatter.js';
export type { DataControllerContract, EditingControllerContract } from './controllercontracts.js';
export { default as Context } from './context.js';
export type { ContextCreateConfig } from './context.js';
export { default as ContextPlugin } from './contextplugin.js';
export type { ContextPluginConstructor } from './contextplugin.js';
export { default as EditingKeystrokeHandler } from './editingkeystrokehandler.js';
export type { CommandKeystrokeDefinition } from './editingkeystrokehandler.js';
export {
	DEFAULT_LOCALE_OPTIONS,
	languageDirectionFor,
	normalizeLanguageConfig,
	type LanguageConfig,
	type LanguageConfigInput,
	type LocaleCatalogConfig,
	type LocaleMessageCatalog,
} from './locale/index.js';
export {
	sanitizeDiagnosticOperation,
	sanitizeDiagnosticValue,
	serializeDiagnosticError,
	summarizeDiagnosticValue,
	truncateDiagnosticString,
	type DiagnosticBugReport,
	type DiagnosticErrorSnapshot,
	type DiagnosticJsonPrimitive,
	type DiagnosticJsonValue,
	type DiagnosticOperationSnapshot,
	type DiagnosticSanitizerOptions,
} from './error/index.js';
export { PendingActions, type PendingAction } from './pendingactions.js';
