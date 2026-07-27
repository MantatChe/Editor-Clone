// SPDX-License-Identifier: MIT

export const ERROR_MAP: Record<string, string> = {
	'utils:invalid-bind': 'Invalid observable bind target.',
	'utils:missing-locale': 'Missing locale translation.',
	'utils:keystroke-invalid': 'Invalid keystroke definition.',
	'core:command-not-found': 'Command not found.',
	'core:command-duplicate': 'Command name is already registered.',
	'core:editor-destroyed': 'Editor has already been destroyed.',
	'core:editor-source-element-missing': 'Editor source element was not found.',
	'core:editor-source-element-invalid': 'Editor source element must be an HTMLElement.',
	'core:editor-class-in-plugin-list': 'Editor classes cannot be included in the plugin list.',
	'core:config-frozen': 'Configuration is frozen after editor initialization.',
	'core:config-unsafe-key': 'Unsafe configuration key rejected.',
	'core:plugin-missing-name': 'Plugin class is missing a pluginName.',
	'core:plugin-circular-dependency': 'Circular plugin dependency detected.',
	'core:plugin-duplicate-name': 'Duplicate plugin name in dependency graph.',
	'engine:data-input-too-large': 'Data input exceeds the configured size limit.',
	'engine:data-input-too-complex': 'Data input exceeds the configured complexity limit.',
	'engine:data-input-invalid-limit': 'Invalid data input limit configuration.',
	'engine:operation-invalid': 'Serialized operation failed runtime validation.',
	'engine:snapshot-invalid': 'Serialized document snapshot failed runtime validation.',
	'clipboard:plain-text-too-large': 'Clipboard plain-text payload exceeds the configured size limit.',
};
