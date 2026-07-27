// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { TableEditing } from '@editor-clone/table';
import EmailHelperCommand from './emailhelpercommand.js';
import EmailHelperDataProcessor from './emailhelperdataprocessor.js';
import { EMAIL_HELPER_COMMAND, EMAIL_HELPER_FORCE_DISABLE_ID, EMAIL_UNSUPPORTED_COMMANDS } from './constants.js';
import {
	readEmailHelperConfig,
	type EmailCompatibilityReport,
	type EmailHelperConfig,
	type NormalizedEmailHelperConfig,
} from './config.js';
import { inlineEmailStyles, type EmailInlineStyleOptions } from './inlinestyles.js';

/** Registers email-helper command, config defaults, export hooks, and compatibility guards. */
export default class EmailHelperEditing extends Plugin {
	static override readonly pluginName = 'EmailHelperEditing';
	static override readonly requires = [TableEditing];

	private _config: NormalizedEmailHelperConfig | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			emailHelper: {
				exportInlineStyles: true,
				stripEditorClasses: false,
				disableUnsupportedCommands: false,
				applyOnInit: false,
				tableWidth: '100%',
				onApply: undefined,
			} satisfies EmailHelperConfig,
		});

		const config = readEmailHelperConfig(editor.config.get('emailHelper'));
		this._config = config;
		if (config.exportInlineStyles) {
			editor.data.useProcessor(
				new EmailHelperDataProcessor(editor.data.processor, {
					stripEditorClasses: config.stripEditorClasses,
				}),
			);
		}
		editor.addCommand(EMAIL_HELPER_COMMAND, new EmailHelperCommand(config));
	}

	override afterInit(): void {
		const config = this._config;
		if (!config) return;
		if (config.disableUnsupportedCommands) this._disableUnsupportedCommands();
		if (config.applyOnInit) this.applyBaseline();
	}

	/** Applies the baseline command and returns a summary of touched tables. */
	applyBaseline(): EmailCompatibilityReport {
		return this.editor.execute(EMAIL_HELPER_COMMAND) as EmailCompatibilityReport;
	}

	/** Returns current editor data post-processed as final email HTML. */
	getEmailHtml(options: EmailInlineStyleOptions = {}): string {
		const config = this._config;
		return inlineEmailStyles(this.editor.getData(), {
			stripEditorClasses: true,
			...(config ? { inlineAllTables: false } : {}),
			...options,
		});
	}

	private _disableUnsupportedCommands(): void {
		for (const name of EMAIL_UNSUPPORTED_COMMANDS) {
			this.editor.commands.get(name)?.forceDisabled(EMAIL_HELPER_FORCE_DISABLE_ID);
		}
	}
}
