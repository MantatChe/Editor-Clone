// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import type { AiGenerateOptions, AiProvider } from '@editor-clone/ai-core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	TrackChangesEditing,
	suggestionMarkerName,
	type Suggestion,
	type SuggestionUser,
} from '@editor-clone/track-changes';
import {
	AI_TRANSLATE_ACCEPT_COMMAND,
	AI_TRANSLATE_REJECT_COMMAND,
	AI_TRANSLATE_RUN_COMMAND,
	DEFAULT_AI_TRANSLATE_MAX_SEGMENTS,
	DEFAULT_AI_TRANSLATE_SYSTEM_PROMPT,
	DEFAULT_AI_TRANSLATE_TARGET_LANGUAGE,
	DEFAULT_AI_TRANSLATE_USER,
} from './constants.js';
import AiTranslateAcceptCommand from './aitranslateacceptcommand.js';
import AiTranslateRejectCommand from './aitranslaterejectcommand.js';
import AiTranslateRunCommand from './aitranslateruncommand.js';
import { AiTranslateSession } from './aitranslatesession.js';
import { parseAiTranslateResponse } from './parser.js';
import { buildAiTranslatePrompt } from './prompt.js';
import { collectAiTranslateTextSegments, type AiTranslateTextSegment } from './textsegments.js';
import { preserveTranslationWhitespace } from './whitespace.js';
import type {
	AiTranslateConfig,
	AiTranslateResolveOptions,
	AiTranslateResultInput,
	AiTranslateRunOptions,
	AiTranslateScope,
	AiTranslateSegment,
	AiTranslateSessionSnapshot,
	AiTranslateUser,
} from './types.js';

/** Coordinates AI translation requests and previews replacements through Track Changes. */
export default class AiTranslateEditing extends Plugin {
	static override readonly pluginName = 'AiTranslateEditing';
	static override readonly requires = [ParagraphEditing, TrackChangesEditing];

	readonly session = new AiTranslateSession('ai-translate-session');

	override init(): void {
		this.editor.config.define({
			aiTranslate: {
				provider: undefined,
				targetLanguage: DEFAULT_AI_TRANSLATE_TARGET_LANGUAGE,
				sourceLanguage: undefined,
				systemPrompt: DEFAULT_AI_TRANSLATE_SYSTEM_PROMPT,
				streamOptions: undefined,
				maxSegments: DEFAULT_AI_TRANSLATE_MAX_SEGMENTS,
				currentUser: DEFAULT_AI_TRANSLATE_USER,
				onChange: undefined,
			} satisfies AiTranslateConfig,
		});
		this.editor.addCommand(AI_TRANSLATE_RUN_COMMAND, new AiTranslateRunCommand());
		this.editor.addCommand(AI_TRANSLATE_ACCEPT_COMMAND, new AiTranslateAcceptCommand());
		this.editor.addCommand(AI_TRANSLATE_REJECT_COMMAND, new AiTranslateRejectCommand());
		this.listenTo(this.session, 'update', (_info, snapshot) => {
			this._notifyChange(snapshot as AiTranslateSessionSnapshot);
			this.editor.commands.get(AI_TRANSLATE_RUN_COMMAND)?.refresh();
			this.editor.commands.get(AI_TRANSLATE_ACCEPT_COMMAND)?.refresh();
			this.editor.commands.get(AI_TRANSLATE_REJECT_COMMAND)?.refresh();
		});
	}

	async runTranslate(options: AiTranslateRunOptions = {}): Promise<AiTranslateSessionSnapshot> {
		const config = this._readConfig();
		const provider = options.provider ?? config.provider;
		if (!provider) throw new Error('AI translate requires an AiProvider');
		if (this.session.state === 'running') throw new Error('AI translate is already running');

		const scope = this._resolveScope(options.scope);
		const targetLanguage = normalizeLanguage(options.targetLanguage ?? config.targetLanguage);
		const sourceLanguage = normalizeOptionalLanguage(options.sourceLanguage ?? config.sourceLanguage);
		const maxSegments = Math.max(
			1,
			Math.floor(options.maxSegments ?? config.maxSegments ?? DEFAULT_AI_TRANSLATE_MAX_SEGMENTS),
		);
		const sourceSegments = collectAiTranslateTextSegments(this.editor, { scope, maxSegments });

		this.session.start({ targetLanguage, sourceLanguage, scope });
		try {
			if (sourceSegments.length === 0) {
				this.session.complete();
				this.fire('translate:done', this.session.snapshot());
				return this.session.snapshot();
			}

			const rawResponse = await this._requestTranslation(provider, sourceSegments, {
				targetLanguage,
				sourceLanguage,
				systemPrompt: options.systemPrompt ?? config.systemPrompt,
				options: { ...(config.streamOptions ?? {}), ...(options.options ?? {}) },
			});
			this.session.setRawResponse(rawResponse);
			const translations = mapTranslations(parseAiTranslateResponse(rawResponse));
			const user = options.currentUser ?? config.currentUser ?? DEFAULT_AI_TRANSLATE_USER;
			const planned = sourceSegments.map(segment => this._planSegment(segment, translations.get(segment.id)));
			for (const segment of [...planned].reverse()) {
				if (segment.status !== 'pending') continue;
				this._materializeSegment(segment as PlannedSegmentWithTranslation, user);
			}
			for (const segment of planned) this.session.addSegment(segment);
			this.session.complete();
			this.fire('translate:done', this.session.snapshot());
			return this.session.snapshot();
		} catch (error) {
			this.session.fail(error);
			this.fire('translate:failed', this.session.snapshot(), error);
			throw error;
		}
	}

	acceptTranslation(options: AiTranslateResolveOptions = {}): AiTranslateSessionSnapshot {
		for (const segment of this._resolveTargetSegments(options.segmentId)) {
			for (const suggestionId of segment.suggestionIds) {
				this.editor.execute('acceptSuggestion', { suggestionId, resolveConflicts: false });
			}
			this.session.updateSegment(segment.id, 'accepted', 'accepted');
			this.fire('segment:accepted', segment);
		}
		return this.session.snapshot();
	}

	rejectTranslation(options: AiTranslateResolveOptions = {}): AiTranslateSessionSnapshot {
		for (const segment of this._resolveTargetSegments(options.segmentId)) {
			for (const suggestionId of segment.suggestionIds) {
				this.editor.execute('rejectSuggestion', { suggestionId, resolution: 'ai-translate rejected' });
			}
			this.session.updateSegment(segment.id, 'rejected', 'rejected');
			this.fire('segment:rejected', segment);
		}
		return this.session.snapshot();
	}

	private async _requestTranslation(
		provider: AiProvider,
		segments: readonly AiTranslateTextSegment[],
		options: {
			readonly targetLanguage: string;
			readonly sourceLanguage?: string;
			readonly systemPrompt?: string;
			readonly options: AiGenerateOptions;
		},
	): Promise<string> {
		const prompt = buildAiTranslatePrompt({
			editor: this.editor,
			data: this.editor.getData(),
			targetLanguage: options.targetLanguage,
			sourceLanguage: options.sourceLanguage,
			segments,
			systemPrompt: options.systemPrompt,
		});
		let text = '';
		this.fire('translate:start', this.session.snapshot());
		for await (const chunk of provider.generate(prompt, options.options)) {
			if (chunk.done || !chunk.text) continue;
			text += chunk.text;
			this.fire('translate:chunk', chunk, text);
		}
		return text;
	}

	private _planSegment(segment: AiTranslateTextSegment, translatedText: string | undefined): PlannedSegment {
		if (translatedText === undefined) {
			return this._segmentFromSource(segment, 'skipped', undefined, [], 'translation not returned');
		}
		const normalizedTranslation = preserveTranslationWhitespace(segment.text, translatedText);
		if (normalizedTranslation === segment.text) {
			return this._segmentFromSource(segment, 'skipped', normalizedTranslation, [], 'translation unchanged');
		}
		return this._segmentFromSource(segment, 'pending', normalizedTranslation, []);
	}

	private _materializeSegment(segment: PlannedSegmentWithTranslation, user: Partial<AiTranslateUser>): void {
		const insertion = this._withSelectionAttributes(
			segment.attributes,
			() =>
				this.editor.execute('suggestInsertion', {
					id: `${segment.id}-translation`,
					text: segment.translatedText,
					range: segment.range,
					replaceSelection: true,
					author: user as Partial<SuggestionUser>,
				}) as Suggestion | null,
		);
		if (!insertion) {
			segment.status = 'skipped';
			segment.reason = 'suggestion could not be created';
			return;
		}
		segment.suggestionIds = [insertion.id];
		const deletionId = `${insertion.id}-delete`;
		if (this.editor.model.markers.has(suggestionMarkerName(deletionId))) segment.suggestionIds.push(deletionId);
	}

	private _segmentFromSource(
		segment: AiTranslateTextSegment,
		status: AiTranslateSegment['status'],
		translatedText: string | undefined,
		suggestionIds: string[],
		reason?: string,
	): PlannedSegment {
		return {
			id: segment.id,
			text: segment.text,
			translatedText,
			status,
			suggestionIds,
			reason,
			range: segment.range,
			attributes: segment.attributes,
		};
	}

	private _resolveScope(scope: AiTranslateScope | undefined): AiTranslateScope {
		if (scope) return scope;
		return this.editor.model.selection.isCollapsed ? 'document' : 'selection';
	}

	private _resolveTargetSegments(segmentId: string | undefined): readonly AiTranslateSegment[] {
		if (segmentId) {
			const segment = this.session.getSegment(segmentId);
			return segment && segment.status === 'pending' ? [segment] : [];
		}
		return this.session.segments.filter(segment => segment.status === 'pending');
	}

	private _readConfig(): AiTranslateConfig {
		return (this.editor.config.get('aiTranslate') as AiTranslateConfig | undefined) ?? {};
	}

	private _notifyChange(snapshot: AiTranslateSessionSnapshot): void {
		this._readConfig().onChange?.(snapshot);
	}

	private _withSelectionAttributes<T>(attributes: readonly (readonly [string, unknown])[], callback: () => T): T {
		const selection = this.editor.model.selection;
		const previous = [...selection.getAttributes()];
		for (const [key] of previous) selection.removeAttribute(key);
		for (const [key, value] of attributes) selection.setAttribute(key, value);
		try {
			return callback();
		} finally {
			for (const [key] of [...selection.getAttributes()]) selection.removeAttribute(key);
			for (const [key, value] of previous) selection.setAttribute(key, value);
		}
	}
}

interface PlannedSegment extends AiTranslateSegment {
	range: AiTranslateTextSegment['range'];
	attributes: AiTranslateTextSegment['attributes'];
	suggestionIds: string[];
	status: AiTranslateSegment['status'];
	reason?: string;
}

interface PlannedSegmentWithTranslation extends PlannedSegment {
	translatedText: string;
}

function mapTranslations(translations: readonly AiTranslateResultInput[]): Map<string, string> {
	const map = new Map<string, string>();
	for (const translation of translations) map.set(translation.id, translation.translatedText);
	return map;
}

function normalizeLanguage(language: string | undefined): string {
	const normalized = language?.trim();
	return normalized || DEFAULT_AI_TRANSLATE_TARGET_LANGUAGE;
}

function normalizeOptionalLanguage(language: string | undefined): string | undefined {
	const normalized = language?.trim();
	return normalized || undefined;
}
