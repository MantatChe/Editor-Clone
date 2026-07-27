// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export const JSON_DOCUMENT_FORMAT = 'editor-clone-document';
export const JSON_DOCUMENT_FORMAT_VERSION = 1;

export interface JsonDocumentData {
	readonly format: typeof JSON_DOCUMENT_FORMAT;
	readonly formatVersion: typeof JSON_DOCUMENT_FORMAT_VERSION;
	readonly document: model.DocumentSnapshot;
}

export type JsonDocumentValidationResult =
	| { readonly ok: true; readonly data: JsonDocumentData }
	| {
			readonly ok: false;
			readonly reason: string;
			readonly code?: string;
			readonly details?: unknown;
			readonly error: unknown;
	  };

export interface DocumentLike {
	toSnapshot(): model.DocumentSnapshot;
}

/** Export the model document as a stable, versioned JSON data envelope. */
export function documentToJson(document: DocumentLike): JsonDocumentData {
	return {
		format: JSON_DOCUMENT_FORMAT,
		formatVersion: JSON_DOCUMENT_FORMAT_VERSION,
		document: document.toSnapshot(),
	};
}

/** Validate a JSON data envelope without throwing. */
export function validateJsonDocument(input: unknown): JsonDocumentValidationResult {
	try {
		return { ok: true, data: assertJsonDocument(input) };
	} catch (error) {
		const coded = error as { code?: unknown; data?: unknown; id?: unknown; context?: unknown };
		const code = typeof coded.code === 'string' ? coded.code : typeof coded.id === 'string' ? coded.id : undefined;
		return {
			ok: false,
			reason: code ?? (error instanceof Error ? error.message : String(error)),
			code,
			details: coded.context ?? coded.data,
			error,
		};
	}
}

/** Validate a JSON data envelope and return a hydrated model document. */
export function documentFromJson(input: unknown): model.Document {
	return model.Document.fromSnapshot(assertJsonDocument(input).document);
}

export function assertJsonDocument(input: unknown): JsonDocumentData {
	if (!isRecord(input)) {
		throw new Error('json-data:expected-record');
	}
	if (input.format !== JSON_DOCUMENT_FORMAT) {
		throw new Error('json-data:unsupported-format');
	}
	if (input.formatVersion !== JSON_DOCUMENT_FORMAT_VERSION) {
		throw new Error('json-data:unsupported-format-version');
	}
	const document = model.Document.fromSnapshot(input.document).toSnapshot();
	return {
		format: JSON_DOCUMENT_FORMAT,
		formatVersion: JSON_DOCUMENT_FORMAT_VERSION,
		document,
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
