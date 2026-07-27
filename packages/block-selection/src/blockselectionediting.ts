// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { view, type conversion } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { EDITOR_WIDGET_SELECTED_CLASS, isWidgetViewElement } from '@editor-clone/widget';
import { isImeCompositionKeyEvent, priorities } from '@editor-clone/utils';
import {
	BLOCK_SELECTION_CLASS,
	BLOCK_SELECTION_EDITING_PLUGIN,
	BLOCK_SELECTION_SELECTED_ATTRIBUTE,
	BLOCK_SELECTION_SELECTED_CLASS,
	COPY_SELECTED_BLOCKS_COMMAND,
	CUT_SELECTED_BLOCKS_COMMAND,
	DELETE_SELECTED_BLOCKS_COMMAND,
	MOVE_SELECTED_BLOCKS_DOWN_COMMAND,
	MOVE_SELECTED_BLOCKS_TO_COMMAND,
	MOVE_SELECTED_BLOCKS_UP_COMMAND,
	SELECT_BLOCK_COMMAND,
	SELECT_NEXT_BLOCK_COMMAND,
	SELECT_PREVIOUS_BLOCK_COMMAND,
} from './constants.js';
import {
	CopySelectedBlocksCommand,
	CutSelectedBlocksCommand,
	DeleteSelectedBlocksCommand,
	MoveSelectedBlocksCommand,
	MoveSelectedBlocksToCommand,
	SelectAdjacentBlockCommand,
	SelectBlockCommand,
} from './blockselectioncommands.js';
import { getSelectedRootBlocks, serializeRootBlocks } from './blockutils.js';
import { installBlockSelectionStyles } from './styles.js';

export interface BlockSelectionConfig {
	/** Enable keyboard shortcuts and clipboard/delete ownership for selected root blocks. */
	readonly enabled?: boolean;
}

type BlockSelectionConfigInput = false | BlockSelectionConfig | undefined;

type SelectionViewWriter = Pick<
	view.ViewWriter | conversion.DowncastConversionApi['writer'],
	'setAttribute' | 'removeAttribute'
>;

type ViewDocumentWithNativeSelectionControls = view.ViewDocument & {
	readonly userInitiatedSelection: boolean;
	_setUserInitiatedSelection(value: boolean): void;
};

/** Adds root-level block selection commands, keyboard handlers, and editing markers. */
export default class BlockSelectionEditing extends Plugin {
	static override readonly pluginName = BLOCK_SELECTION_EDITING_PLUGIN;
	static override readonly requires = [ParagraphEditing];

	private readonly _markedElements = new Set<view.ViewElement>();
	private _allowNextNativeSelectionChange = false;

	override init(): void {
		installBlockSelectionStyles();
		this.editor.config.define({ blockSelection: { enabled: true } satisfies BlockSelectionConfig });
		this._registerCommands();
		this._registerEditingDowncastSelectionMarker();
		this._registerInputHandlers();
	}

	override afterInit(): void {
		this._refreshSelectionMarkers();
	}

	override destroy(): void {
		this.editor.editing.view.change(writer => this._clearSelectionMarkers(writer));
		super.destroy();
	}

	private _registerCommands(): void {
		const editor = this.editor;
		editor.addCommand(SELECT_BLOCK_COMMAND, new SelectBlockCommand());
		editor.addCommand(SELECT_PREVIOUS_BLOCK_COMMAND, new SelectAdjacentBlockCommand('previous'));
		editor.addCommand(SELECT_NEXT_BLOCK_COMMAND, new SelectAdjacentBlockCommand('next'));
		editor.addCommand(DELETE_SELECTED_BLOCKS_COMMAND, new DeleteSelectedBlocksCommand());
		editor.addCommand(COPY_SELECTED_BLOCKS_COMMAND, new CopySelectedBlocksCommand());
		editor.addCommand(CUT_SELECTED_BLOCKS_COMMAND, new CutSelectedBlocksCommand());
		editor.addCommand(MOVE_SELECTED_BLOCKS_UP_COMMAND, new MoveSelectedBlocksCommand('up'));
		editor.addCommand(MOVE_SELECTED_BLOCKS_DOWN_COMMAND, new MoveSelectedBlocksCommand('down'));
		editor.addCommand(MOVE_SELECTED_BLOCKS_TO_COMMAND, new MoveSelectedBlocksToCommand());
		editor.keystrokes.set('Alt+Shift+ArrowUp', (_event, cancel) => {
			if (!executeFreshCommand(editor, SELECT_PREVIOUS_BLOCK_COMMAND)) return false;
			cancel();
			return true;
		});
		editor.keystrokes.set('Alt+Shift+ArrowDown', (_event, cancel) => {
			if (!executeFreshCommand(editor, SELECT_NEXT_BLOCK_COMMAND)) return false;
			cancel();
			return true;
		});
		editor.keystrokes.set('Ctrl+Alt+Shift+ArrowUp', (_event, cancel) => {
			if (!executeFreshCommand(editor, MOVE_SELECTED_BLOCKS_UP_COMMAND)) return false;
			cancel();
			return true;
		});
		editor.keystrokes.set('Ctrl+Alt+Shift+ArrowDown', (_event, cancel) => {
			if (!executeFreshCommand(editor, MOVE_SELECTED_BLOCKS_DOWN_COMMAND)) return false;
			cancel();
			return true;
		});
	}

	private _registerEditingDowncastSelectionMarker(): void {
		this.editor.conversion.editingDowncast.onSelection((_info, _data, api) => {
			this._refreshSelectionMarkers(api.writer);
		}, priorities.low);
	}

	private _registerInputHandlers(): void {
		const viewDocument = this.editor.editing.view;
		for (const eventName of ['mousedown', 'pointerdown'] as const) {
			this.listenTo(
				viewDocument,
				eventName,
				() => {
					if (!this._hasSelectedBlocks()) return;
					this._allowNextNativeSelectionChange = true;
				},
				{ priority: priorities.highest },
			);
		}

		this.listenTo(
			viewDocument,
			'selectionchange',
			evt => {
				if (readBlockSelectionConfig(this.editor.config.get('blockSelection')) === false) return;
				if (getSelectedRootBlocks(this.editor.model.selection, this.editor.model.schema).length === 0) return;
				if (this._allowNextNativeSelectionChange) {
					this._allowNextNativeSelectionChange = false;
					return;
				}
				(viewDocument as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
				evt.stop();
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			viewDocument,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				const commandName = blockSelectionMoveCommand(event) ?? blockSelectionArrowCommand(event);
				if (!commandName) return;
				event.preventDefault();
				evt.stop();
				(viewDocument as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
				executeFreshCommand(this.editor, commandName);
				(viewDocument as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			viewDocument,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				if (event.inputType !== 'deleteContentBackward' && event.inputType !== 'deleteContentForward') return;
				if (!this._hasSelectedBlocks()) return;
				event.preventDefault();
				evt.stop();
				this.editor.execute(DELETE_SELECTED_BLOCKS_COMMAND);
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			viewDocument,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.isComposing || viewDocument.isComposing) return;
				if (event.key !== 'Backspace' && event.key !== 'Delete') return;
				if (!this._hasSelectedBlocks()) return;
				event.preventDefault();
				evt.stop();
				this.editor.execute(DELETE_SELECTED_BLOCKS_COMMAND);
			},
			{ priority: priorities.highest },
		);

		this.listenTo(viewDocument, 'copy', (evt, ...args) => {
			if (this._writeSelectedBlocksToClipboard(args[0] as ClipboardEvent, false)) evt.stop();
		});

		this.listenTo(viewDocument, 'cut', (evt, ...args) => {
			if (this._writeSelectedBlocksToClipboard(args[0] as ClipboardEvent, true)) evt.stop();
		});
	}

	private _writeSelectedBlocksToClipboard(event: ClipboardEvent, removeSelection: boolean): boolean {
		const blocks = getSelectedRootBlocks(this.editor.model.selection, this.editor.model.schema);
		if (blocks.length === 0) return false;
		const data = removeSelection
			? (this.editor.execute(CUT_SELECTED_BLOCKS_COMMAND) as ReturnType<typeof serializeRootBlocks>)
			: serializeRootBlocks(this.editor, blocks);
		if (!data) return false;
		event.preventDefault();
		event.clipboardData?.setData('text/html', data.html);
		event.clipboardData?.setData('text/plain', data.text);
		return true;
	}

	private _hasSelectedBlocks(): boolean {
		return (
			readBlockSelectionConfig(this.editor.config.get('blockSelection')) !== false &&
			getSelectedRootBlocks(this.editor.model.selection, this.editor.model.schema).length > 0
		);
	}

	private _refreshSelectionMarkers(writer?: SelectionViewWriter): void {
		if (writer) {
			this._refreshSelectionMarkersWithWriter(writer);
			return;
		}
		this.editor.editing.view.change(viewWriter => this._refreshSelectionMarkersWithWriter(viewWriter));
	}

	private _refreshSelectionMarkersWithWriter(writer: SelectionViewWriter): void {
		this._clearSelectionMarkers(writer);
		if (readBlockSelectionConfig(this.editor.config.get('blockSelection')) === false) return;
		for (const block of getSelectedRootBlocks(this.editor.model.selection, this.editor.model.schema)) {
			const viewElement = this.editor.editing.mapper.toViewElement(block);
			if (!viewElement) continue;
			setBlockSelectionMarker(writer, viewElement, true);
			this._markedElements.add(viewElement);
		}
	}

	private _clearSelectionMarkers(writer: SelectionViewWriter): void {
		for (const element of this._markedElements) {
			setBlockSelectionMarker(writer, element, false);
		}
		this._markedElements.clear();
	}
}

export function readBlockSelectionConfig(input: unknown): boolean {
	if (input === false) return false;
	const config = input as BlockSelectionConfigInput;
	if (!config) return true;
	return config?.enabled !== false;
}

function setBlockSelectionMarker(writer: SelectionViewWriter, element: view.ViewElement, selected: boolean): void {
	if (selected) {
		writer.setAttribute(element, BLOCK_SELECTION_SELECTED_ATTRIBUTE, 'true');
		setClassToken(writer, element, BLOCK_SELECTION_CLASS, true);
		setClassToken(writer, element, BLOCK_SELECTION_SELECTED_CLASS, true);
		if (isWidgetViewElement(element)) setClassToken(writer, element, EDITOR_WIDGET_SELECTED_CLASS, true);
		return;
	}
	writer.removeAttribute(element, BLOCK_SELECTION_SELECTED_ATTRIBUTE);
	setClassToken(writer, element, BLOCK_SELECTION_SELECTED_CLASS, false);
	if (isWidgetViewElement(element)) setClassToken(writer, element, EDITOR_WIDGET_SELECTED_CLASS, false);
}

function executeFreshCommand(editor: Editor, commandName: string): boolean {
	const command = editor.commands.get(commandName);
	command?.refresh();
	if (!command?.isEnabled) return false;
	editor.execute(commandName);
	return true;
}

function blockSelectionArrowCommand(event: KeyboardEvent): string | null {
	if (isImeCompositionKeyEvent(event)) return null;
	if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return null;
	if (event.key === 'ArrowUp') return SELECT_PREVIOUS_BLOCK_COMMAND;
	if (event.key === 'ArrowDown') return SELECT_NEXT_BLOCK_COMMAND;
	return null;
}

function blockSelectionMoveCommand(event: KeyboardEvent): string | null {
	if (isImeCompositionKeyEvent(event)) return null;
	if (!event.ctrlKey || !event.altKey || !event.shiftKey || event.metaKey) return null;
	if (event.key === 'ArrowUp') return MOVE_SELECTED_BLOCKS_UP_COMMAND;
	if (event.key === 'ArrowDown') return MOVE_SELECTED_BLOCKS_DOWN_COMMAND;
	return null;
}

function setClassToken(writer: SelectionViewWriter, element: view.ViewElement, token: string, present: boolean): void {
	const tokens = new Set((element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
	if (present) tokens.add(token);
	else tokens.delete(token);
	const value = [...tokens].join(' ');
	if (value) writer.setAttribute(element, 'class', value);
	else writer.removeAttribute(element, 'class');
}
