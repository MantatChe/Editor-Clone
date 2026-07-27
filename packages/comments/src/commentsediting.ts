// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { conversion, model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	COMMENT_BOUNDARY_CLASS,
	COMMENT_END_TAG,
	COMMENT_MARKER_MODEL,
	COMMENT_START_TAG,
	COMMENT_THREAD_DATA_ATTR,
	COMMENT_THREAD_ID_ATTR,
	COMMENT_UNSAVED_ATTR,
} from './constants.js';
import { isCommentMarkerName, serializeCommentThread, threadIdFromCommentMarkerName } from './commentutils.js';
import CommentsDataProcessor from './commentsdataprocessor.js';
import { CommentsRepository } from './commentsrepository.js';
import AddCommentThreadCommand from './commands/addcommentthreadcommand.js';
import ReplyCommentThreadCommand from './commands/replycommentthreadcommand.js';
import ResolveCommentThreadCommand from './commands/resolvecommentthreadcommand.js';
import RemoveCommentThreadCommand from './commands/removecommentthreadcommand.js';
import type { CommentThread, CommentUser, CommentsConfig } from './types.js';

const COMMENT_HIGHLIGHT_PRIORITY = 6;

interface MarkerDowncastData {
	readonly markerName?: string;
	readonly range?: model.Range;
	readonly affectsData?: boolean;
}

type DowncastConversionApi = conversion.DowncastConversionApi;

interface MarkerBoundaryData {
	readonly markerName?: string;
	readonly boundary?: 'start' | 'end';
}

/** Registers comment marker commands plus editing/data conversion. */
export default class CommentsEditing extends Plugin {
	static override readonly pluginName = 'CommentsEditing';
	static override readonly requires = [ParagraphEditing];

	readonly repository: CommentsRepository;
	private readonly _markerElements = new Map<string, view.AttributeElement>();
	private readonly _currentUser: Partial<CommentUser> | undefined;
	private _processor: CommentsDataProcessor | null = null;
	private _onChange: ((threads: readonly CommentThread[]) => void) | null = null;

	constructor(editor: Editor) {
		super(editor);
		const config = readCommentsConfig(editor.config.get('comments'));
		this._currentUser = config.currentUser;
		this.repository = new CommentsRepository({ currentUser: this._currentUser });
	}

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			comments: {
				container: null,
				currentUser: undefined,
				onChange: undefined,
			} satisfies CommentsConfig,
		});

		this._wrapDataProcessor();
		this._registerDataConversion();
		this._registerEditingConversion();
		editor.addCommand('addCommentThread', new AddCommentThreadCommand(this.repository, () => this._currentUser));
		editor.addCommand(
			'replyCommentThread',
			new ReplyCommentThreadCommand(this.repository, () => this._currentUser),
		);
		editor.addCommand('resolveCommentThread', new ResolveCommentThreadCommand(this.repository));
		editor.addCommand('removeCommentThread', new RemoveCommentThreadCommand(this.repository));

		this.listenTo(editor.model, 'change:data', () => this._syncRepositoryFromDocument());
	}

	override afterInit(): void {
		const config = readCommentsConfig(this.editor.config.get('comments'));
		this._onChange = config.onChange ?? null;
		if (this._onChange) {
			this.listenTo(this.repository, 'change:threads', (_info, threads) =>
				this._onChange?.(threads as readonly CommentThread[]),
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

	private _wrapDataProcessor(): void {
		const current = this.editor.data.processor;
		if (current instanceof CommentsDataProcessor) {
			this._processor = current;
			return;
		}
		this._processor = new CommentsDataProcessor(current);
		this.editor.data.useProcessor(this._processor);
	}

	private _registerDataConversion(): void {
		const upcast = this.editor.conversion.upcast;
		upcast.registerDataMarker({
			model: COMMENT_MARKER_MODEL,
			view: COMMENT_START_TAG,
			converterPriority: priorities.high,
		});
		upcast.registerDataMarker({
			model: COMMENT_MARKER_MODEL,
			view: COMMENT_END_TAG,
			converterPriority: priorities.high,
		});

		this.editor.conversion.for('dataDowncast').markerToData({
			model: COMMENT_MARKER_MODEL,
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
				if (!isCommentMarkerName(markerName) || !markerData.range) return;
				const threadId = threadIdFromCommentMarkerName(markerName) ?? markerName;
				const viewRange = tryMapCommentRange(api, markerData.range);
				if (!viewRange) return;
				const thread = this.repository.getThread(threadId);
				const unsaved = isUnsavedCommentThread(thread);
				const classes = [COMMENT_BOUNDARY_CLASS];
				if (thread?.resolved) classes.push('ck-comment-marker--resolved');
				if (unsaved) classes.push('ck-comment-marker--unsaved');
				const attributes: Record<string, string> = {
					class: classes.join(' '),
					'data-comment-thread-id': threadId,
					role: 'mark',
					'aria-label': unsaved ? `Unsaved comment thread ${threadId}` : `Comment thread ${threadId}`,
				};
				if (unsaved) attributes[COMMENT_UNSAVED_ATTR] = 'true';
				const markerEl = api.writer.createAttributeElement('mark', COMMENT_HIGHLIGHT_PRIORITY, {
					...attributes,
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
				if (!isCommentMarkerName(markerName) || !markerData.range) return;
				const markerEl = this._markerElements.get(markerName);
				const viewRange = tryMapCommentRange(api, markerData.range);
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
		const markerName = data.markerName ?? COMMENT_MARKER_MODEL;
		const threadId = threadIdFromCommentMarkerName(markerName) ?? markerName;
		const tag = data.boundary === 'end' ? COMMENT_END_TAG : COMMENT_START_TAG;
		const attrs: Record<string, string> = {
			[COMMENT_THREAD_ID_ATTR]: threadId,
		};
		if (tag === COMMENT_START_TAG) {
			const thread = this.repository.getThread(threadId);
			if (thread) attrs[COMMENT_THREAD_DATA_ATTR] = serializeCommentThread(thread);
			if (thread?.resolved) attrs.resolved = 'true';
			if (isUnsavedCommentThread(thread)) attrs[COMMENT_UNSAVED_ATTR] = 'true';
		}
		return writer.createContainerElement(tag, attrs);
	}

	private _syncRepositoryFromDocument(): void {
		if (this._processor) this.repository.importSerializedThreads(this._processor.lastImportedThreads);
		this.repository.syncWithMarkerNames([...this.editor.model.markers.getAll()].map(marker => marker.name));
	}
}

function readCommentsConfig(raw: unknown): CommentsConfig {
	return raw && typeof raw === 'object' ? (raw as CommentsConfig) : {};
}

function isUnsavedCommentThread(thread: CommentThread | null): boolean {
	return !thread || thread.comments.length === 0;
}

function tryMapCommentRange(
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
