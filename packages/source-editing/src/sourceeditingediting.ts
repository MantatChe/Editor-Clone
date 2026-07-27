// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { dataprocessor } from '@editor-clone/engine';
import { resolveClassicEditableHost } from './classiceditablehost.js';
import {
	assertSourceEditingConfigCompatible,
	getSourceEditingCustomVoidElements,
	getSourceEditingPreserveInvalidHtml,
	getSourceEditingStartupMode,
	isSourceEditingEnabled,
} from './config.js';
import { SOURCE_EDITING_COMMAND } from './constants.js';
import SourceEditingCommand from './sourceeditingcommand.js';
import SourceEditingController from './sourceeditingcontroller.js';

/** Registers source editing command and classic editable host binding. */
export default class SourceEditingEditing extends Plugin {
	static override readonly pluginName = 'SourceEditingEditing';

	readonly controller = new SourceEditingController(
		this.editor,
		() => getSourceEditingCustomVoidElements(this.editor.config.get('sourceEditing')),
		() => getSourceEditingPreserveInvalidHtml(this.editor.config.get('sourceEditing')),
	);
	private _restoreGetData: (() => void) | null = null;
	private _restoreSetData: (() => void) | null = null;
	private _restoreExecute: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			sourceEditing: {
				enabled: true,
				startupMode: 'wysiwyg',
				customVoidElements: [],
				preserveInvalidHtml: false,
			},
			enhancedSourceEditing: {
				enabled: false,
			},
		});

		assertSourceEditingConfigCompatible(
			editor.config.get('sourceEditing'),
			editor.config.get('enhancedSourceEditing'),
		);
		const customVoidElements = getSourceEditingCustomVoidElements(editor.config.get('sourceEditing'));
		resolveHtmlDataProcessor(editor.data.processor)?.allowCustomVoidElements(customVoidElements);

		editor.addCommand(
			SOURCE_EDITING_COMMAND,
			new SourceEditingCommand(this.controller, () => isSourceEditingEnabled(editor.config.get('sourceEditing'))),
		);
		this._patchEditorGetData();
		this._patchEditorSetData();
		this._patchEditorExecute();
		this.listenTo(editor, 'ready', () => {
			this.controller.bindHost(resolveClassicEditableHost(editor));
			const command = editor.commands.get(SOURCE_EDITING_COMMAND);
			command?.refresh();
			const sourceEditingConfig = editor.config.get('sourceEditing');
			if (
				isSourceEditingEnabled(sourceEditingConfig) &&
				getSourceEditingStartupMode(sourceEditingConfig) === 'source'
			) {
				this.controller.enter(editor.getData());
				command?.refresh();
			}
		});
	}

	private _patchEditorGetData(): void {
		if (this._restoreGetData) return;
		const editor = this.editor;
		const originalGetData = editor.getData.bind(editor);
		editor.getData = ((...args: Parameters<typeof originalGetData>) => {
			if (this.controller.isSourceMode) return this.controller.getSourceData();
			const options = args[0];
			const preservedSourceData = this.controller.getPreservedSourceData();
			if (preservedSourceData !== null && (!options?.rootName || options.rootName === 'main')) {
				return preservedSourceData;
			}
			return originalGetData(...args);
		}) as typeof editor.getData;
		this._restoreGetData = () => {
			editor.getData = originalGetData as typeof editor.getData;
		};
	}

	private _patchEditorSetData(): void {
		if (this._restoreSetData) return;
		const editor = this.editor;
		const originalSetData = editor.setData.bind(editor);
		editor.setData = ((...args: Parameters<typeof originalSetData>) => {
			const [data] = args;
			if (!this.controller.isApplyingSourceCommit) {
				this.controller.clearPreservedSourceData();
			}
			originalSetData(...args);
			this.controller.setSourceData(data);
		}) as typeof editor.setData;
		this._restoreSetData = () => {
			editor.setData = originalSetData as typeof editor.setData;
		};
	}

	private _patchEditorExecute(): void {
		if (this._restoreExecute) return;
		const editor = this.editor;
		const originalExecute = editor.execute.bind(editor);
		editor.execute = ((name: string, ...args: unknown[]) => {
			if (this.controller.handleSourceHistoryCommand(name)) return true;
			return originalExecute(name, ...args);
		}) as typeof editor.execute;
		this._restoreExecute = () => {
			editor.execute = originalExecute as typeof editor.execute;
		};
	}

	override destroy(): void {
		this._restoreExecute?.();
		this._restoreExecute = null;
		this._restoreSetData?.();
		this._restoreSetData = null;
		this._restoreGetData?.();
		this._restoreGetData = null;
		this.controller.destroy();
		super.destroy();
	}
}

function resolveHtmlDataProcessor(
	processor: dataprocessor.DataProcessor,
	seen: WeakSet<object> = new WeakSet(),
): CustomVoidHtmlDataProcessor | null {
	if (processor instanceof dataprocessor.HtmlDataProcessor) {
		const configurableProcessor = processor as CustomVoidHtmlDataProcessor;
		return typeof configurableProcessor.allowCustomVoidElements === 'function' ? configurableProcessor : null;
	}
	if (!processor || typeof processor !== 'object' || seen.has(processor)) return null;
	seen.add(processor);
	const wrapped = processor as { readonly htmlProcessor?: unknown; readonly innerProcessor?: unknown };
	for (const candidate of [wrapped.htmlProcessor, wrapped.innerProcessor]) {
		if (
			candidate &&
			typeof candidate === 'object' &&
			typeof (candidate as { toView?: unknown }).toView === 'function' &&
			typeof (candidate as { toData?: unknown }).toData === 'function'
		) {
			const resolved = resolveHtmlDataProcessor(candidate as dataprocessor.DataProcessor, seen);
			if (resolved) return resolved;
		}
	}
	return null;
}

type CustomVoidHtmlDataProcessor = dataprocessor.HtmlDataProcessor & {
	allowCustomVoidElements(names: readonly string[]): void;
};
