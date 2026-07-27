// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { insertTextAtSelection } from '@editor-clone/typing';
import type { AiGenerateOptions } from '@editor-clone/ai-core';
import AiQuickActionCommand from './aiquickactioncommand.js';
import { AI_QUICK_ACTION_COMMAND, AI_QUICK_ACTION_PREVIEW_MARKER } from './constants.js';
import { resolveQuickActions } from './defaultactions.js';
import { AiQuickActionSession } from './session.js';
import { getRangeText } from './textutils.js';
import type { AiQuickActionDefinition, AiQuickActionExecuteOptions, AiQuickActionsConfig } from './types.js';

interface ActiveRange {
	readonly start: model.Position;
	readonly end: model.Position;
}

/** Editing pipeline for selection-scoped AI quick actions. */
export default class AiQuickActionsEditing extends Plugin {
	static override readonly pluginName = 'AiQuickActionsEditing';
	static override readonly requires = [ParagraphEditing];

	private _activeSession: AiQuickActionSession | null = null;
	private _sessionSeq = 0;

	override init(): void {
		this.editor.config.define({
			aiQuickActions: {
				actions: undefined,
				provider: undefined,
				defaultLanguage: 'English',
				container: undefined,
				streamOptions: undefined,
			},
		});
		this.editor.addCommand(AI_QUICK_ACTION_COMMAND, new AiQuickActionCommand());
	}

	get actions(): readonly AiQuickActionDefinition[] {
		const config = this._readConfig();
		return resolveQuickActions(config.actions);
	}

	get activeSession(): AiQuickActionSession | null {
		return this._activeSession;
	}

	async runAction(options: AiQuickActionExecuteOptions = {}): Promise<AiQuickActionSession> {
		const editor = this.editor;
		const range = editor.model.selection.getFirstRange();
		if (!range || range.isCollapsed) throw new Error('AI quick actions require a non-collapsed selection');

		const config = this._readConfig();
		const action = this._resolveAction(options, config);
		const provider = options.provider ?? config.provider;
		if (!provider) throw new Error('AI quick actions require an AiProvider');

		this._clearPreviewMarker();
		const originalText = getRangeText(range);
		const session = new AiQuickActionSession({
			id: `ai-quick-action-${++this._sessionSeq}`,
			actionId: action.id,
			originalText,
			markerName: AI_QUICK_ACTION_PREVIEW_MARKER,
		});
		this._activeSession = session;
		this.fire('session:start', session);

		const prompt = this._buildPrompt(action, options.language ?? config.defaultLanguage, originalText);
		const streamOptions = {
			...(config.streamOptions ?? {}),
			...(options.options ?? {}),
		} satisfies AiGenerateOptions;
		const activeRange = this._replaceSelectionWithEmptyPreview(range);

		try {
			for await (const chunk of provider.generate(prompt, streamOptions)) {
				if (chunk.done || !chunk.text) continue;
				this._appendChunk(session, activeRange, chunk.text);
			}
			session.setState('done');
			this.fire('session:done', session);
			return session;
		} catch (error) {
			this._restoreOriginal(session, activeRange);
			session.setState('failed', error);
			this.fire('session:failed', session, error);
			throw error;
		}
	}

	acceptActiveSession(): AiQuickActionSession | null {
		const session = this._activeSession;
		if (!session) return null;
		this._clearPreviewMarker();
		session.setState('accepted');
		this._activeSession = null;
		this.fire('session:accepted', session);
		return session;
	}

	rejectActiveSession(): AiQuickActionSession | null {
		const session = this._activeSession;
		if (!session) return null;
		const marker = this.editor.model.markers.get(session.markerName);
		if (marker) this._restoreOriginal(session, { start: marker.getStart(), end: marker.getEnd() });
		else this._clearPreviewMarker();
		session.setState('rejected');
		this._activeSession = null;
		this.fire('session:rejected', session);
		return session;
	}

	override destroy(): void {
		this._clearPreviewMarker();
		this._activeSession = null;
		super.destroy();
	}

	private _readConfig(): AiQuickActionsConfig {
		return (this.editor.config.get('aiQuickActions') as AiQuickActionsConfig | undefined) ?? {};
	}

	private _resolveAction(
		options: AiQuickActionExecuteOptions,
		config: AiQuickActionsConfig,
	): AiQuickActionDefinition {
		if (options.action) return options.action;
		const actions = resolveQuickActions(config.actions);
		const actionId = options.actionId ?? actions[0]?.id;
		const action = actions.find(item => item.id === actionId);
		if (!action) throw new Error(`Unknown AI quick action: ${String(actionId)}`);
		return action;
	}

	private _buildPrompt(action: AiQuickActionDefinition, language: string | undefined, selectedText: string): string {
		if (typeof action.prompt === 'string')
			return action.prompt.replaceAll('{{text}}', selectedText).replaceAll('{{language}}', language ?? '');
		return action.prompt({
			editor: this.editor,
			action,
			selectedText,
			documentText: this.editor.getData(),
			language,
		});
	}

	private _replaceSelectionWithEmptyPreview(range: model.Range): ActiveRange {
		let activeRange: ActiveRange | null = null;
		this.editor.model.change(writer => {
			const start = range.start;
			writer.remove(range);
			writer.setSelection(start);
			const collapsed = new model.Range(start);
			writer.addMarker(AI_QUICK_ACTION_PREVIEW_MARKER, {
				range: collapsed,
				usingOperation: false,
				affectsData: false,
			});
			activeRange = { start, end: start };
		});
		return activeRange!;
	}

	private _appendChunk(session: AiQuickActionSession, activeRange: ActiveRange, text: string): void {
		this.editor.model.change(writer => {
			const marker = this.editor.model.markers.get(session.markerName);
			const start = marker?.getStart() ?? activeRange.start;
			const end = marker?.getEnd() ?? activeRange.end;
			writer.setSelection(end);
			insertTextAtSelection(writer, this.editor.model.selection, text);
			const nextEnd = this.editor.model.selection.getFirstPosition() ?? end;
			const nextRange = new model.Range(start, nextEnd);
			if (this.editor.model.markers.has(session.markerName)) {
				writer.updateMarker(session.markerName, { range: nextRange });
			} else {
				writer.addMarker(session.markerName, { range: nextRange, usingOperation: false, affectsData: false });
			}
		});
		session.append(text);
	}

	private _restoreOriginal(session: AiQuickActionSession, activeRange: ActiveRange): void {
		this.editor.model.change(writer => {
			const marker = this.editor.model.markers.get(session.markerName);
			const range = marker ? marker.getRange() : new model.Range(activeRange.start, activeRange.end);
			writer.remove(range);
			writer.setSelection(range.start);
			insertTextAtSelection(writer, this.editor.model.selection, session.originalText);
			writer.removeMarker(session.markerName);
		});
	}

	private _clearPreviewMarker(): void {
		this.editor.model.change(writer => {
			if (this.editor.model.markers.has(AI_QUICK_ACTION_PREVIEW_MARKER)) {
				writer.removeMarker(AI_QUICK_ACTION_PREVIEW_MARKER);
			}
		});
	}
}
