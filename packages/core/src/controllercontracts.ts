// SPDX-License-Identifier: MIT

import type { conversion, controller, dataprocessor, model, view } from '@editor-clone/engine';

/**
 * Core-facing data controller contract.
 *
 * The concrete implementation currently lives in `@editor-clone/engine`, but the
 * editor public surface should depend on a structural contract rather than the
 * engine controller class.
 */
export interface DataControllerContract {
	readonly model: model.Document;
	readonly conversion: conversion.Conversion;
	processor: dataprocessor.DataProcessor;
	readonly isInitialized: boolean;
	init(initialData?: string): void;
	useProcessor(processor: dataprocessor.DataProcessor): void;
	set(data: string, options?: controller.DataControllerSetOptions): void;
	get(options?: controller.DataControllerGetOptions): string;
	toView(data: string): view.ViewDocumentFragment;
	toData(viewFragment: view.ViewDocumentFragment): string;
	insertHtml(html: string, options?: controller.DataControllerInsertHtmlOptions): void;
}

/** Core-facing editing controller contract. */
export interface EditingControllerContract {
	readonly model: model.Document;
	readonly view: view.ViewDocument;
	readonly conversion: conversion.Conversion;
	readonly mapper: conversion.Mapper;
	readonly downcastDispatcher: conversion.DowncastDispatcher;
	init(): void;
	destroy(): void;
	forceRender(): void;
	reconvertItem(item: model.Node): void;
	reconvertMarker(markerOrName: model.Marker | string): void;
}
