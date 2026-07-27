// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { conversion, model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { getInsertionAttributes, insertTextAtSelection } from '@editor-clone/typing';
import { priorities } from '@editor-clone/utils';
import AcceptAllSuggestionsCommand, {
	type AcceptAllSuggestionsCommandOptions,
} from './commands/acceptallsuggestionscommand.js';
import AcceptSuggestionCommand, { type AcceptSuggestionCommandOptions } from './commands/acceptsuggestioncommand.js';
import RejectAllSuggestionsCommand, {
	type RejectAllSuggestionsCommandOptions,
} from './commands/rejectallsuggestionscommand.js';
import RejectSuggestionCommand, { type RejectSuggestionCommandOptions } from './commands/rejectsuggestioncommand.js';
import ResolveSuggestionConflictCommand, {
	type ResolveSuggestionConflictCommandOptions,
} from './commands/resolvesuggestionconflictcommand.js';
import SuggestDeletionCommand, { type SuggestDeletionCommandOptions } from './commands/suggestdeletioncommand.js';
import SuggestInsertionCommand, { type SuggestInsertionCommandOptions } from './commands/suggestinsertioncommand.js';
import ToggleTrackChangesCommand from './commands/toggletrackchangescommand.js';
import {
	SUGGESTION_BOUNDARY_CLASS,
	SUGGESTION_DATA_ATTR,
	SUGGESTION_END_TAG,
	SUGGESTION_ID_ATTR,
	SUGGESTION_MARKER_MODEL,
	SUGGESTION_START_TAG,
	SUGGESTION_TYPE_ATTR,
} from './constants.js';
import {
	extractTextFromRange,
	isSuggestionMarkerName,
	normalizeSuggestionId,
	rangeForDeletion,
	rangesOverlap,
	serializeSuggestion,
	suggestionIdFromMarkerName,
	suggestionMarkerName,
} from './suggestionutils.js';
import TrackChangesDataProcessor from './trackchangesdataprocessor.js';
import { TrackChangesRepository } from './trackchangesrepository.js';
import { installTrackChangesStyles } from './trackchangesstyles.js';
import type { Suggestion, SuggestionInput, SuggestionType, SuggestionUser, TrackChangesConfig } from './types.js';

const SUGGESTION_HIGHLIGHT_PRIORITY = 7;
const HANDLED_INPUT_TYPES = new Set([
	'insertText',
	'insertReplacementText',
	'deleteContentBackward',
	'deleteContentForward',
]);
const COMPOSITION_INPUT_TYPES = new Set(['insertCompositionText', 'deleteCompositionText']);

type DowncastConversionApi = conversion.DowncastConversionApi;

interface MarkerDowncastData {
	readonly markerName?: string;
	readonly range?: model.Range;
}

interface MarkerBoundaryData {
	readonly markerName?: string;
	readonly boundary?: 'start' | 'end';
}

/** Registers suggestion mode commands plus input interception and data/editing conversion. */
export default class TrackChangesEditing extends Plugin {
	static override readonly pluginName = 'TrackChangesEditing';
	static override readonly requires = [ParagraphEditing];

	readonly repository: TrackChangesRepository;
	private readonly _markerElements = new Map<string, view.AttributeElement>();
	private readonly _currentUser: Partial<SuggestionUser> | undefined;
	private _processor: TrackChangesDataProcessor | null = null;
	private _onChange: ((suggestions: readonly Suggestion[]) => void) | null = null;
	private _suppressNextInput = false;
	private _activeInsertionSuggestionId: string | null = null;
	private _activeInsertionStart: model.Position | null = null;
	private _activeInsertionEnd: model.Position | null = null;
	private _activeInsertionText = '';
	private _structuralSuggestionSequence = 0;

	constructor(editor: Editor) {
		super(editor);
		const config = readTrackChangesConfig(editor.config.get('trackChanges'));
		this._currentUser = config.currentUser;
		this.repository = new TrackChangesRepository({ currentUser: this._currentUser });
		this.set('isSuggestionModeEnabled', config.enabled === true);
	}

	get isSuggestionModeEnabled(): boolean {
		return this.get('isSuggestionModeEnabled') === true;
	}

	setSuggestionMode(enabled: boolean): void {
		this.set('isSuggestionModeEnabled', enabled);
	}

	override init(): void {
		const editor = this.editor;
		installTrackChangesStyles();
		editor.config.define({
			trackChanges: {
				container: null,
				currentUser: undefined,
				enabled: false,
				onChange: undefined,
			} satisfies TrackChangesConfig,
		});

		this._wrapDataProcessor();
		this._registerDataConversion();
		this._registerEditingConversion();
		this._registerCommands();
		this._registerSuggestionInput();

		this.listenTo(editor.model, 'change:data', (_info, payload) => {
			this._syncRepositoryFromDocument();
			this._trackInsertedStructuralObjects(payload as model.ChangeDataPayload);
		});
	}

	override afterInit(): void {
		const config = readTrackChangesConfig(this.editor.config.get('trackChanges'));
		this._onChange = config.onChange ?? null;
		if (this._onChange) {
			this.listenTo(this.repository, 'change:suggestions', (_info, suggestions) =>
				this._onChange?.(suggestions as readonly Suggestion[]),
			);
		}
		this._syncRepositoryFromDocument();
	}

	override destroy(): void {
		this._markerElements.clear();
		this._processor = null;
		this._onChange = null;
		super.destroy();
	}

	private _registerCommands(): void {
		this.editor.addCommand(
			'toggleTrackChanges',
			new ToggleTrackChangesCommand(enabled => this.setSuggestionMode(enabled)),
		);
		this.editor.addCommand(
			'suggestInsertion',
			new SuggestInsertionCommand(options => this._suggestInsertion(options)),
		);
		this.editor.addCommand(
			'suggestDeletion',
			new SuggestDeletionCommand(options => this._suggestDeletion(options)),
		);
		this.editor.addCommand(
			'acceptSuggestion',
			new AcceptSuggestionCommand(options => this._acceptSuggestion(options)),
		);
		this.editor.addCommand(
			'acceptAllSuggestions',
			new AcceptAllSuggestionsCommand(options => this._acceptAllSuggestions(options)),
		);
		this.editor.addCommand(
			'rejectSuggestion',
			new RejectSuggestionCommand(options => this._rejectSuggestion(options)),
		);
		this.editor.addCommand(
			'rejectAllSuggestions',
			new RejectAllSuggestionsCommand(options => this._rejectAllSuggestions(options)),
		);
		this.editor.addCommand(
			'resolveSuggestionConflict',
			new ResolveSuggestionConflictCommand(options => this._resolveSuggestionConflict(options)),
		);
	}

	private _registerSuggestionInput(): void {
		const viewDocument = this.editor.editing.view;
		this.listenTo(
			viewDocument,
			'beforeinput',
			(info, ...args) => {
				if (this._handleBeforeInput(args[0] as InputEvent)) info.stop();
			},
			{ priority: priorities.highest },
		);
		this.listenTo(
			viewDocument,
			'input',
			(info, ...args) => {
				if (this._handleInputFallback(args[0] as InputEvent)) info.stop();
			},
			{ priority: priorities.highest },
		);
		this.listenTo(
			viewDocument,
			'compositionend',
			(info, ...args) => {
				if (this._handleCompositionEnd(args[0] as CompositionEvent)) info.stop();
			},
			{ priority: priorities.highest },
		);
	}

	private _handleBeforeInput(event: InputEvent): boolean {
		if (!this.isSuggestionModeEnabled || event.defaultPrevented) return false;
		if (isNativeComposingInput(event) || this.editor.editing.view.isComposing) return false;
		if (!HANDLED_INPUT_TYPES.has(event.inputType)) return false;

		const data = event.data ?? '';
		if ((event.inputType === 'insertText' || event.inputType === 'insertReplacementText') && !data) return false;

		event.preventDefault();
		this._suppressNextInput = true;
		if (event.inputType === 'insertText' || event.inputType === 'insertReplacementText') {
			this._suggestInsertion({ text: data });
			return true;
		}
		this._suggestDeletion({ direction: event.inputType === 'deleteContentForward' ? 'forward' : 'backward' });
		return true;
	}

	private _handleInputFallback(event: InputEvent): boolean {
		if (this._suppressNextInput) {
			this._suppressNextInput = false;
			return true;
		}
		if (!this.isSuggestionModeEnabled || event.defaultPrevented || this.editor.editing.view.isComposing)
			return false;
		const data = event.data ?? '';
		if ((event.inputType === 'insertText' || event.inputType === 'insertReplacementText') && data) {
			this._suggestInsertion({ text: data });
			return true;
		}
		return false;
	}

	private _handleCompositionEnd(event: CompositionEvent): boolean {
		if (!this.isSuggestionModeEnabled) return false;
		const data = event.data ?? '';
		if (!data) return false;
		this._suggestInsertion({ text: data });
		return true;
	}

	private _suggestInsertion(options: SuggestInsertionCommandOptions): Suggestion | null {
		if (!options.text) return null;
		let result: Suggestion | null = null;
		this.editor.model.change(writer => {
			const selection = this.editor.model.selection;
			const range = options.range ?? selection.getFirstRange();
			if (!range) return;
			const replacing = options.replaceSelection !== false && !range.isCollapsed;
			if (replacing || options.id) this._resetActiveInsertionSuggestion();
			const deletionInput = replacing
				? this._createSuggestionInput('deletion', {
						id: `${normalizeSuggestionId(options.id)}-delete`,
						author: options.author,
						createdAt: options.createdAt,
						originalText: extractTextFromRange(range),
					})
				: null;

			writer.setSelection(range.start);
			const insertionStart = this.editor.model.selection.getFirstPosition();
			if (!insertionStart) return;
			const attrs = getInsertionAttributes(
				this.editor.model.selection,
				{
					plainInsert: true,
					insertText: options.text,
				},
				this.editor.model.schema,
			);
			const adjacentSuggestionBoundaries = collectPendingSuggestionBoundariesAt(this, insertionStart);
			if (
				adjacentSuggestionBoundaries.length > 0 &&
				insertionStart.parent instanceof model.Element &&
				this.editor.model.schema.checkChild(insertionStart.parent, '$text')
			) {
				writer.insertText(options.text, attrs, insertionStart.parent, insertionStart.offset);
				writer.setSelection(writer.createPositionAt(insertionStart.parent, insertionStart.offset + options.text.length));
			} else {
				insertTextAtSelection(writer, this.editor.model.selection, options.text, attrs, { plainInsert: true });
			}
			const insertionEnd = this.editor.model.selection.getFirstPosition();
			if (!insertionEnd) return;
			restoreTrailingSuggestionBoundaries(writer, adjacentSuggestionBoundaries);
			const insertionRange = new model.Range(insertionStart, insertionEnd);
			const canExtendActive =
				!replacing &&
				!options.id &&
				this._activeInsertionSuggestionId !== null &&
				this._activeInsertionStart !== null &&
				this._activeInsertionEnd?.isEqual(insertionStart) === true;
			const activeInsertionId = canExtendActive ? this._activeInsertionSuggestionId! : options.id;
			const activeInsertionStart = canExtendActive ? this._activeInsertionStart! : insertionStart;
			const insertionInput = this._createSuggestionInput('insertion', {
				id: activeInsertionId,
				author: options.author,
				createdAt: options.createdAt,
				proposedText: canExtendActive ? `${this._activeInsertionText}${options.text}` : options.text,
			});
			const insertionMarkerRange = canExtendActive
				? new model.Range(activeInsertionStart, insertionEnd)
				: insertionRange;
			const insertionSuggestion = this._addSuggestionMarker(writer, insertionMarkerRange, insertionInput);
			if (!replacing && !options.id) {
				this._activeInsertionSuggestionId = insertionSuggestion.id;
				this._activeInsertionStart = insertionMarkerRange.start;
				this._activeInsertionEnd = insertionEnd;
				this._activeInsertionText = insertionSuggestion.proposedText ?? '';
			} else {
				this._resetActiveInsertionSuggestion();
			}

			if (deletionInput) {
				const deletionRange = shiftFlatRange(range, options.text.length) ?? range;
				const deletionSuggestion = this._addSuggestionMarker(writer, deletionRange, deletionInput);
				this.repository.addConflict(insertionSuggestion.id, deletionSuggestion.id);
			}
			result = insertionSuggestion;
		});
		return result;
	}

	private _suggestDeletion(options: SuggestDeletionCommandOptions): Suggestion | null {
		this._resetActiveInsertionSuggestion();
		let result: Suggestion | null = null;
		this.editor.model.change(writer => {
			const range =
				options.range ?? rangeForDeletion(this.editor.model.selection, options.direction ?? 'backward');
			if (!range || range.isCollapsed) return;
			result = this._addSuggestionMarker(
				writer,
				range,
				this._createSuggestionInput('deletion', {
					id: options.id,
					author: options.author,
					createdAt: options.createdAt,
					originalText: extractTextFromRange(range),
				}),
			);
		});
		return result;
	}

	private _acceptSuggestion(options: AcceptSuggestionCommandOptions): Suggestion | null {
		const suggestion = this.repository.getSuggestion(options.suggestionId);
		if (!suggestion) return null;
		const conflictIds = options.resolveConflicts === false ? [] : suggestion.conflictsWith;
		this.editor.model.change(writer => {
			for (const conflictId of conflictIds) {
				const pairedAction = this._getReplacementPairAction(suggestion, conflictId, 'accept');
				this._applySuggestionResolution(
					writer,
					conflictId,
					pairedAction ?? 'reject',
					pairedAction ? `replacement pair:${suggestion.id}` : `conflict loser:${suggestion.id}`,
				);
			}
			this._applySuggestionResolution(writer, suggestion.id, 'accept', 'accepted');
		});
		return this.repository.getSuggestion(suggestion.id);
	}

	private _acceptAllSuggestions(options: AcceptAllSuggestionsCommandOptions = {}): readonly Suggestion[] {
		const suggestions = this._collectBulkSuggestionSnapshot(options.suggestionIds);
		this.editor.model.change(writer => {
			for (const suggestion of suggestions) {
				this._applySuggestionResolution(writer, suggestion.id, 'accept', 'bulk accepted');
			}
		});
		return suggestions.map(suggestion => this.repository.getSuggestion(suggestion.id)).filter(isSuggestion);
	}

	private _rejectSuggestion(options: RejectSuggestionCommandOptions): Suggestion | null {
		const suggestion = this.repository.getSuggestion(options.suggestionId);
		if (!suggestion) return null;
		this.editor.model.change(writer => {
			for (const conflictId of suggestion.conflictsWith) {
				const pairedAction = this._getReplacementPairAction(suggestion, conflictId, 'reject');
				if (pairedAction) {
					this._applySuggestionResolution(
						writer,
						conflictId,
						pairedAction,
						`replacement pair:${suggestion.id}`,
					);
				}
			}
			this._applySuggestionResolution(writer, suggestion.id, 'reject', options.resolution ?? 'rejected');
		});
		return this.repository.getSuggestion(suggestion.id);
	}

	private _rejectAllSuggestions(options: RejectAllSuggestionsCommandOptions = {}): readonly Suggestion[] {
		const suggestions = this._collectBulkSuggestionSnapshot(options.suggestionIds);
		this.editor.model.change(writer => {
			for (const suggestion of suggestions) {
				this._applySuggestionResolution(
					writer,
					suggestion.id,
					'reject',
					options.resolution ?? 'bulk rejected',
				);
			}
		});
		return suggestions.map(suggestion => this.repository.getSuggestion(suggestion.id)).filter(isSuggestion);
	}

	private _resolveSuggestionConflict(options: ResolveSuggestionConflictCommandOptions): Suggestion | null {
		const winner = this.repository.getSuggestion(options.winnerId);
		if (!winner) return null;
		const loserIds = options.loserIds ?? winner.conflictsWith;
		this.editor.model.change(writer => {
			for (const loserId of loserIds) {
				const pairedAction = this._getReplacementPairAction(winner, loserId, 'accept');
				this._applySuggestionResolution(
					writer,
					loserId,
					pairedAction ?? 'reject',
					pairedAction ? `replacement pair:${winner.id}` : `conflict loser:${winner.id}`,
				);
			}
			this._applySuggestionResolution(writer, winner.id, 'accept', 'conflict winner');
		});
		return this.repository.getSuggestion(winner.id);
	}

	private _collectBulkSuggestionSnapshot(suggestionIds: readonly string[] | undefined): readonly Suggestion[] {
		const requestedIds = suggestionIds?.map(id => normalizeSuggestionId(id));
		const requested = requestedIds ? new Set(requestedIds) : null;
		return this.repository.pendingSuggestions
			.filter(suggestion => !requested || requested.has(suggestion.id))
			.sort((a, b) => {
				const markerA = this.editor.model.markers.get(suggestionMarkerName(a.id));
				const markerB = this.editor.model.markers.get(suggestionMarkerName(b.id));
				const startA = markerA?.getRange().start;
				const startB = markerB?.getRange().start;
				const relation = startA && startB ? startA.compareWith(startB) : 'different';
				if (relation === 'before') return 1;
				if (relation === 'after') return -1;
				return b.id.localeCompare(a.id);
			});
	}

	private _applySuggestionResolution(
		writer: model.Writer,
		suggestionId: string,
		action: 'accept' | 'reject',
		resolution: string,
	): void {
		if (normalizeSuggestionId(suggestionId) === this._activeInsertionSuggestionId) {
			this._resetActiveInsertionSuggestion();
		}
		const suggestion = this.repository.getSuggestion(suggestionId);
		if (!suggestion || suggestion.status !== 'pending') return;
		const markerName = suggestionMarkerName(suggestion.id);
		const marker = this.editor.model.markers.get(markerName);
		const range = marker?.getRange();
		if (marker) writer.removeMarker(markerName);
		if (
			range &&
			((suggestion.type === 'insertion' && action === 'reject') ||
				(suggestion.type === 'deletion' && action === 'accept'))
		) {
			removeSuggestedContent(writer, range);
		}
		if (action === 'accept') this.repository.accept(suggestion.id, resolution);
		else this.repository.reject(suggestion.id, resolution);
	}

	private _addSuggestionMarker(writer: model.Writer, range: model.Range, input: SuggestionInput): Suggestion {
		const overlaps = this._findOverlappingSuggestionIds(range, input.id);
		const suggestion = this.repository.upsertSuggestion({
			...input,
			conflictsWith: [...(input.conflictsWith ?? []), ...overlaps],
		});
		const markerName = suggestionMarkerName(suggestion.id);
		if (this.editor.model.markers.has(markerName)) {
			writer.updateMarker(markerName, { range, affectsData: true });
		} else {
			writer.addMarker(markerName, { range, usingOperation: true, affectsData: true });
		}
		for (const conflictId of overlaps) this.repository.addConflict(suggestion.id, conflictId);
		return suggestion;
	}

	private _resetActiveInsertionSuggestion(): void {
		this._activeInsertionSuggestionId = null;
		this._activeInsertionStart = null;
		this._activeInsertionEnd = null;
		this._activeInsertionText = '';
	}

	private _findOverlappingSuggestionIds(range: model.Range, ownId: unknown): string[] {
		const own = normalizeSuggestionId(ownId);
		const out = new Set<string>();
		for (const marker of this.editor.model.markers.getAll()) {
			const id = suggestionIdFromMarkerName(marker.name);
			if (!id || id === own) continue;
			const suggestion = this.repository.getSuggestion(id);
			if (suggestion?.status !== 'pending') continue;
			if (rangesOverlap(range, marker.getRange())) out.add(id);
		}
		return [...out].sort();
	}

	private _getReplacementPairAction(
		suggestion: Suggestion,
		conflictId: string,
		action: 'accept' | 'reject',
	): 'accept' | 'reject' | null {
		const conflict = this.repository.getSuggestion(conflictId);
		if (!conflict || conflict.status !== 'pending') return null;
		if (suggestion.type === conflict.type) return null;
		const marker = this.editor.model.markers.get(suggestionMarkerName(suggestion.id));
		const conflictMarker = this.editor.model.markers.get(suggestionMarkerName(conflict.id));
		if (!marker || !conflictMarker) return null;
		const range = marker.getRange();
		const conflictRange = conflictMarker.getRange();
		const insertionRange = suggestion.type === 'insertion' ? range : conflictRange;
		const deletionRange = suggestion.type === 'deletion' ? range : conflictRange;
		const isAdjacentReplacement =
			insertionRange.end.isEqual(deletionRange.start) || deletionRange.end.isEqual(insertionRange.start);
		if (!isAdjacentReplacement) return null;
		return action;
	}

	private _createSuggestionInput(
		type: SuggestionType,
		input: Omit<SuggestionInput, 'type' | 'status'>,
	): SuggestionInput {
		return {
			...input,
			id: input.id ? normalizeSuggestionId(input.id) : normalizeSuggestionId(),
			type,
			status: 'pending',
			author: input.author ?? this._currentUser,
		};
	}

	private _wrapDataProcessor(): void {
		const current = this.editor.data.processor;
		if (current instanceof TrackChangesDataProcessor) {
			this._processor = current;
			return;
		}
		this._processor = new TrackChangesDataProcessor(current);
		this.editor.data.useProcessor(this._processor);
	}

	private _registerDataConversion(): void {
		const upcast = this.editor.conversion.upcast;
		upcast.registerDataMarker({
			model: SUGGESTION_MARKER_MODEL,
			view: SUGGESTION_START_TAG,
			converterPriority: priorities.high,
		});
		upcast.registerDataMarker({
			model: SUGGESTION_MARKER_MODEL,
			view: SUGGESTION_END_TAG,
			converterPriority: priorities.high,
		});

		this.editor.conversion.for('dataDowncast').markerToData({
			model: SUGGESTION_MARKER_MODEL,
			view: (rawData, api) => this._createDataBoundary(rawData as MarkerBoundaryData, api.writer),
			converterPriority: priorities.high,
		});
	}

	private _registerEditingConversion(): void {
		const downcast = this.editor.conversion.editingDowncast;
		downcast.on(
			'addMarker',
			(_info, data, rawApi) => {
				const markerData = data as MarkerDowncastData;
				const api = rawApi as DowncastConversionApi;
				const markerName = markerData.markerName ?? '';
				if (!isSuggestionMarkerName(markerName) || !markerData.range) return;
				const suggestionId = suggestionIdFromMarkerName(markerName) ?? markerName;
				const suggestion = this.repository.getSuggestion(suggestionId);
				const viewRange = tryMapSuggestionRange(api, markerData.range);
				if (!viewRange) return;
				const markerEl = api.writer.createAttributeElement('span', SUGGESTION_HIGHLIGHT_PRIORITY, {
					class: `${SUGGESTION_BOUNDARY_CLASS} ${SUGGESTION_BOUNDARY_CLASS}_${suggestion?.type ?? 'unknown'}`,
					'data-suggestion-id': suggestionId,
					'data-suggestion-type': suggestion?.type ?? 'unknown',
					role: 'mark',
					'aria-label': `${suggestion?.type ?? 'Suggestion'} suggestion ${suggestionId}`,
				});
				try {
					api.writer.wrap(viewRange, markerEl);
				} catch (error) {
					if (error instanceof RangeError) return;
					throw error;
				}
				this._markerElements.set(markerName, markerEl);
			},
			{ priority: priorities.normal },
		);

		downcast.on(
			'removeMarker',
			(_info, data, rawApi) => {
				const markerData = data as MarkerDowncastData;
				const api = rawApi as DowncastConversionApi;
				const markerName = markerData.markerName ?? '';
				if (!isSuggestionMarkerName(markerName) || !markerData.range) return;
				const markerEl = this._markerElements.get(markerName);
				const viewRange = tryMapSuggestionRange(api, markerData.range);
				if (markerEl && viewRange) {
					try {
						api.writer.unwrap(viewRange, markerEl);
					} catch (error) {
						if (!(error instanceof RangeError)) throw error;
					}
				}
				this._markerElements.delete(markerName);
			},
			{ priority: priorities.normal },
		);
	}

	private _createDataBoundary(data: MarkerBoundaryData, writer: view.DowncastWriter): view.ViewElement {
		const markerName = data.markerName ?? SUGGESTION_MARKER_MODEL;
		const suggestionId = suggestionIdFromMarkerName(markerName) ?? markerName;
		const tag = data.boundary === 'end' ? SUGGESTION_END_TAG : SUGGESTION_START_TAG;
		const suggestion = this.repository.getSuggestion(suggestionId);
		const attrs: Record<string, string> = {
			[SUGGESTION_ID_ATTR]: suggestionId,
			[SUGGESTION_TYPE_ATTR]: suggestion?.type ?? 'insertion',
		};
		if (tag === SUGGESTION_START_TAG && suggestion) attrs[SUGGESTION_DATA_ATTR] = serializeSuggestion(suggestion);
		return writer.createContainerElement(tag, attrs);
	}

	private _syncRepositoryFromDocument(): void {
		if (this._processor) this.repository.importSerializedSuggestions(this._processor.lastImportedSuggestions);
		this.repository.syncWithMarkerNames([...this.editor.model.markers.getAll()].map(marker => marker.name));
	}

	/** Keeps structural breaks inside suggestion mode instead of bypassing tracking. */
	private _trackInsertedStructuralObjects(payload: model.ChangeDataPayload): void {
		if (!this.isSuggestionModeEnabled || !payload?.changes?.length) return;
		const structuralObjects: Array<{ element: model.Element; label: string }> = [];
		for (const change of payload.changes) {
			if (change.type !== 'insert') continue;
			const label = change.name === 'pageBreak' ? 'page break' : change.name === 'hardBreak' ? 'line break' : null;
			if (!label) continue;
			try {
				const inserted = change.position.nodeAfter;
				if (
					inserted instanceof model.Element &&
					inserted.name === change.name &&
					!structuralObjects.some(item => item.element === inserted)
				) {
					structuralObjects.push({ element: inserted, label });
				}
			} catch {
				// A later operation in the same batch may have moved the original diff position.
			}
		}
		if (structuralObjects.length === 0) return;

		this.editor.model.change(writer => {
			for (const { element, label } of structuralObjects) {
				if (!element.parent) continue;
				const range = writer.createRangeOn(element);
				const id = `${element.name}-${++this._structuralSuggestionSequence}`;
				this._addSuggestionMarker(
					writer,
					range,
					this._createSuggestionInput('insertion', {
						id,
						author: this._currentUser,
						proposedText: label,
					}),
				);
			}
		});
	}
}

function readTrackChangesConfig(raw: unknown): TrackChangesConfig {
	return raw && typeof raw === 'object' ? (raw as TrackChangesConfig) : {};
}

function isSuggestion(value: Suggestion | null): value is Suggestion {
	return value !== null;
}

function isNativeComposingInput(event: InputEvent): boolean {
	return event.isComposing || COMPOSITION_INPUT_TYPES.has(event.inputType);
}

function tryMapSuggestionRange(
	api: DowncastConversionApi,
	range: model.Range,
): ReturnType<DowncastConversionApi['mapper']['toViewRange']> | null {
	try {
		return api.mapper.toViewRange(range);
	} catch (error) {
		if (error instanceof RangeError) return null;
		throw error;
	}
}

function removeSuggestedContent(writer: model.Writer, range: model.Range): void {
	const wholeParagraph = getWholeParagraphRangeParent(range);
	if (wholeParagraph) {
		writer.remove(wholeParagraph);
		return;
	}
	writer.remove(range);
}

function getWholeParagraphRangeParent(range: model.Range): model.Element | null {
	if (!range.isFlat || range.start.parent !== range.end.parent) return null;
	const parent = range.start.parent;
	if (!(parent instanceof model.Element) || parent.name !== 'paragraph') return null;
	if (range.start.offset !== 0 || range.end.offset !== parent.maxOffset) return null;
	const container = parent.parent;
	if (!(container instanceof model.Element) && !(container instanceof model.RootElement)) return null;
	if (container.childCount <= 1) return null;
	return parent;
}

interface SuggestionBoundarySnapshot {
	readonly markerName: string;
	readonly range: model.Range;
	readonly boundary: 'start' | 'end';
}

function collectPendingSuggestionBoundariesAt(
	editing: TrackChangesEditing,
	position: model.Position,
): SuggestionBoundarySnapshot[] {
	const out: SuggestionBoundarySnapshot[] = [];
	for (const marker of editing.editor.model.markers.getAll()) {
		const id = suggestionIdFromMarkerName(marker.name);
		if (!id) continue;
		const suggestion = editing.repository.getSuggestion(id);
		if (suggestion?.status !== 'pending') continue;
		const range = marker.getRange();
		if (range.start.isEqual(position)) out.push({ markerName: marker.name, range, boundary: 'start' });
		if (range.end.isEqual(position)) out.push({ markerName: marker.name, range, boundary: 'end' });
	}
	return out;
}

function restoreTrailingSuggestionBoundaries(
	writer: model.Writer,
	boundaries: readonly SuggestionBoundarySnapshot[],
): void {
	for (const snapshot of boundaries) {
		if (snapshot.boundary !== 'end') continue;
		if (!writer.model.markers.has(snapshot.markerName)) continue;
		writer.updateMarker(snapshot.markerName, { range: snapshot.range });
	}
}

function shiftFlatRange(range: model.Range, shift: number): model.Range | null {
	if (!range.isFlat) return null;
	return new model.Range(range.start.getShiftedBy(shift), range.end.getShiftedBy(shift));
}
