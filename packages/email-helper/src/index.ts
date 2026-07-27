// SPDX-License-Identifier: MIT

export { default as EmailHelper } from './emailhelper.js';
export { default as EmailHelperEditing } from './emailhelperediting.js';
export { default as EmailHelperUI } from './emailhelperui.js';
export { default as EmailHelperCommand, type EmailHelperCommandOptions } from './emailhelpercommand.js';
export {
	default as EmailHelperDataProcessor,
	type EmailHelperDataProcessorOptions,
} from './emailhelperdataprocessor.js';
export { inlineEmailStyles, type EmailInlineStyleOptions } from './inlinestyles.js';
export {
	default as EmailQuotedThreadController,
	DEFAULT_EMAIL_QUOTED_THREAD_SELECTORS,
	type EmailQuotedThreadControllerOptions,
	type EmailQuotedThreadToggleEvent,
} from './quotedthreadcontroller.js';
export {
	createEmailEditorConfig,
	readEmailHelperConfig,
	sanitizeEmailToolbarItems,
	type EmailCompatibilityReport,
	type EmailEditorConfigPreset,
	type EmailEditorConfigPresetOptions,
	type EmailHelperConfig,
	type NormalizedEmailHelperConfig,
} from './config.js';
export {
	EMAIL_BASELINE_TOOLBAR_ITEMS,
	EMAIL_HELPER_COMMAND,
	EMAIL_HELPER_COMPONENT,
	EMAIL_HELPER_FORCE_DISABLE_ID,
	EMAIL_UNSUPPORTED_COMMANDS,
	EMAIL_UNSUPPORTED_TOOLBAR_ITEMS,
} from './constants.js';
