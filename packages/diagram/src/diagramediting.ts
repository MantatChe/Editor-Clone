// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import {
	DIAGRAM_DATA_TYPE_ATTRIBUTE,
	DIAGRAM_COMMAND,
	DIAGRAM_LANGUAGE_ATTRIBUTE,
	DIAGRAM_LANGUAGE_DATA_ATTRIBUTE,
	DIAGRAM_MODEL,
	DIAGRAM_SOURCE_ATTRIBUTE,
	DIAGRAM_TYPE_ATTRIBUTE,
	DIAGRAM_VIEW_CLASS,
	DIAGRAM_VIEW_TAG,
	DIAGRAM_WIDGET_CLASS,
	DEFAULT_DIAGRAM_TYPE,
	INSERT_DIAGRAM_COMMAND,
} from './constants.js';
import { resolveDiagramConfig, type DiagramConfig } from './diagramconfig.js';
import InsertDiagramCommand from './diagramcommand.js';
import { renderDiagramPreview, type DiagramPreviewResult } from './diagramutils.js';

/**
 * Registers diagram block schema, conversion (upcast, editing downcast,
 * data downcast), and the `diagram` command with the legacy
 * `insertDiagram` alias.
 */
export default class DiagramEditing extends Plugin {
	static override readonly pluginName = 'DiagramEditing';
	static override readonly requires = [];

	private _diagramConfig!: DiagramConfig;

	override init(): void {
		const editor = this.editor;

		// Resolve the diagram config from editor configuration.
		const rawConfig = editor.config.get( 'diagram' ) as Partial<DiagramConfig> | undefined;
		this._diagramConfig = resolveDiagramConfig( rawConfig );

		// -- Schema --
		// Register 'diagram' as a $blockObject with 'source' and 'diagramType' attributes.
		editor.model.schema.register( DIAGRAM_MODEL, {
			inheritAllFrom: '$blockObject',
			allowAttributes: [ DIAGRAM_SOURCE_ATTRIBUTE, DIAGRAM_TYPE_ATTRIBUTE, DIAGRAM_LANGUAGE_ATTRIBUTE ],
		} );

		// -- Upcast --
		// <div class="diagram" data-diagram-type="..."><code>source</code></div> -> diagram element
		this._registerUpcast();

		// -- Editing downcast --
		// diagram element -> widget with SVG preview
		this._registerEditingDowncast();

		// -- Data downcast --
		// diagram element -> <div class="diagram" data-diagram-type="..."><code>source</code></div>
		this._registerDataDowncast();

		// -- Commands --
		editor.addCommand( DIAGRAM_COMMAND, new InsertDiagramCommand() );
		editor.addCommand( INSERT_DIAGRAM_COMMAND, new InsertDiagramCommand() );
	}

	private _registerUpcast(): void {
		const editor = this.editor;

		editor.conversion.upcast.onElement(
			DIAGRAM_VIEW_TAG,
			( { element, consumable } ) => {
				// Only upcast <div class="diagram">
				const classAttr = element.getAttribute( 'class' );
				if ( typeof classAttr !== 'string' || !classAttr.split( /\s+/ ).includes( DIAGRAM_VIEW_CLASS ) ) {
					return null;
				}

				if ( !consumable.consume( element, 'name' ) ) {
					return null;
				}

				// Extract source from <code> child
				const source = extractCodeChildText( element );
				if ( !source ) {
					return null;
				}

				// Read diagram type
				const diagramType = normalizeDiagramType(
					element.getAttribute( DIAGRAM_DATA_TYPE_ATTRIBUTE )
				);

				return {
					name: DIAGRAM_MODEL,
					attributes: {
						[ DIAGRAM_SOURCE_ATTRIBUTE ]: source,
						[ DIAGRAM_TYPE_ATTRIBUTE ]: diagramType,
					},
					children: [],
				};
			},
			priorities.high
		);

		// Also upcast <pre data-diagram-language="...">source</pre> (fallback/round-trip format).
		editor.conversion.upcast.onElement(
			'pre',
			( { element, consumable } ) => {
				const lang = element.getAttribute( DIAGRAM_LANGUAGE_DATA_ATTRIBUTE );
				if ( typeof lang !== 'string' ) {
					return null;
				}
				if ( !consumable.consume( element, 'name' ) ) {
					return null;
				}
				const source = collectViewText( element ).replace( /\u00a0/g, ' ' ).trim();
				if ( !source ) {
					return null;
				}
				return {
					name: DIAGRAM_MODEL,
					attributes: {
						[ DIAGRAM_SOURCE_ATTRIBUTE ]: source,
						[ DIAGRAM_LANGUAGE_ATTRIBUTE ]: lang,
						[ DIAGRAM_TYPE_ATTRIBUTE ]: lang,
					},
					children: [],
				};
			},
			priorities.high
		);
	}

	private _registerEditingDowncast(): void {
		const dispatcher = this.editor.conversion.editingDowncast;
		const diagramConfig = this._diagramConfig;

		dispatcher.onInsert(
			DIAGRAM_MODEL,
			( _info, data, api ) => {
				if ( !( data.item instanceof model.Element ) || data.item.name !== DIAGRAM_MODEL ) {
					return;
				}
				if ( !api.consumable.consume( data.item, 'name' ) ) {
					return;
				}

				const wrapper = api.writer.createContainerElement( 'div' );
				writeEditingView( wrapper, data.item, api, diagramConfig );
				toWidget( api.writer, wrapper, {
					label: 'Diagram widget',
					className: DIAGRAM_WIDGET_CLASS,
				} );
				api.mapper.bindElements( data.item, wrapper );
			},
			priorities.high
		);

		for ( const attribute of [ DIAGRAM_SOURCE_ATTRIBUTE, DIAGRAM_TYPE_ATTRIBUTE, DIAGRAM_LANGUAGE_ATTRIBUTE ] ) {
			dispatcher.onAttribute(
				attribute,
				( _info, data, api ) => {
					if ( !( data.item instanceof model.Element ) || data.item.name !== DIAGRAM_MODEL ) {
						return;
					}
					if ( !api.consumable.consume( data.item, `attribute:${ attribute }` ) ) {
						return;
					}
					const wrapper = api.mapper.toViewElement( data.item );
					if ( !wrapper ) {
						return;
					}
					writeEditingView( wrapper, data.item, api, diagramConfig );
					toWidget( api.writer, wrapper, {
						label: 'Diagram widget',
						className: DIAGRAM_WIDGET_CLASS,
					} );
				},
				priorities.high
			);
		}
	}

	private _registerDataDowncast(): void {
		const dispatcher = this.editor.conversion.dataDowncast;

		dispatcher.onInsert(
			DIAGRAM_MODEL,
			( _info, data, api ) => {
				if ( !( data.item instanceof model.Element ) || data.item.name !== DIAGRAM_MODEL ) {
					return;
				}
				if ( !api.consumable.consume( data.item, 'name' ) ) {
					return;
				}

				const viewElement = createDataView( data.item, api );
				api.mapper.bindElements( data.item, viewElement );
			},
			priorities.high
		);

		for ( const attribute of [ DIAGRAM_SOURCE_ATTRIBUTE, DIAGRAM_TYPE_ATTRIBUTE, DIAGRAM_LANGUAGE_ATTRIBUTE ] ) {
			dispatcher.onAttribute(
				attribute,
				( _info, data, api ) => {
					if ( !( data.item instanceof model.Element ) || data.item.name !== DIAGRAM_MODEL ) {
						return;
					}
					if ( !api.consumable.consume( data.item, `attribute:${ attribute }` ) ) {
						return;
					}
					const viewElement = api.mapper.toViewElement( data.item );
					if ( !viewElement ) {
						return;
					}
					updateDataView( viewElement, data.item, api );
				},
				priorities.high
			);
		}
	}
}

// -- Editing view helpers --

function writeEditingView(
	wrapper: view.ViewElement,
	item: model.Element,
	api: conversion.DowncastConversionApi,
	diagramConfig: DiagramConfig
): void {
	const source = readStringAttribute( item, DIAGRAM_SOURCE_ATTRIBUTE );
	const diagramType = readStringAttribute( item, DIAGRAM_TYPE_ATTRIBUTE ) || DEFAULT_DIAGRAM_TYPE;
	const language = readStringAttribute( item, DIAGRAM_LANGUAGE_ATTRIBUTE ) || diagramType;
	const preview = renderDiagramPreview( { language, source }, diagramConfig.renderer );

	api.writer.setAttribute( wrapper, 'class', `${ DIAGRAM_WIDGET_CLASS } editor-diagram-editing` );
	api.writer.setAttribute( wrapper, DIAGRAM_DATA_TYPE_ATTRIBUTE, diagramType );
	api.writer.setAttribute( wrapper, DIAGRAM_LANGUAGE_DATA_ATTRIBUTE, language );
	api.writer.setAttribute( wrapper, 'aria-label', `Diagram: ${ language }` );
	api.writer.setAttribute( wrapper, 'title', `${ language } diagram` );
	api.writer.setAttribute( wrapper, 'data-editor-clone-diagram', 'true' );
	api.writer.setAttribute( wrapper, 'data-editor-clone-diagram-status', preview.status );
	if ( preview.error ) {
		api.writer.setAttribute( wrapper, 'data-editor-clone-diagram-error', preview.error );
	}
	else {
		api.writer.removeAttribute( wrapper, 'data-editor-clone-diagram-error' );
	}

	api.writer.clear( wrapper );
	api.writer.append( wrapper, createSourcePane( language, source, api ) );
	api.writer.append( wrapper, createPreviewPane( preview, api ) );
}

function createSourcePane(
	language: string,
	source: string,
	api: conversion.DowncastConversionApi
): view.ViewElement {
	const pane = api.writer.createContainerElement( 'div', {
		class: 'editor-diagram__source-pane',
	} );
	const label = api.writer.createContainerElement( 'span', {
		class: 'editor-diagram__pane-label',
	} );
	api.writer.append( label, api.writer.createText( 'Source' ) );

	const pre = api.writer.createContainerElement( 'pre', {
		[ DIAGRAM_LANGUAGE_DATA_ATTRIBUTE ]: language,
	} );
	const code = api.writer.createContainerElement( 'code' );
	api.writer.append( code, api.writer.createText( source ) );
	api.writer.append( pre, code );
	api.writer.append( pane, label );
	api.writer.append( pane, pre );
	return pane;
}

function createPreviewPane(
	preview: DiagramPreviewResult,
	api: conversion.DowncastConversionApi
): view.ViewElement {
	const pane = api.writer.createContainerElement( 'div', {
		class: 'editor-diagram__preview-pane',
	} );
	const label = api.writer.createContainerElement( 'span', {
		class: 'editor-diagram__pane-label',
	} );
	api.writer.append( label, api.writer.createText( 'Preview' ) );
	api.writer.append( pane, label );
	api.writer.append( pane, createPreviewRawElement( preview, api.writer.document ) );
	return pane;
}

function createPreviewRawElement(
	preview: DiagramPreviewResult,
	viewDocument: view.ViewDocument | null
): view.RawElement {
	const raw = new view.RawElement( viewDocument, 'div' ) as view.RawElement & {
		_domValue: Node | null;
		_renderCallback: ( ( domElement: HTMLElement ) => void ) | null;
	};
	const domValue = buildPreviewDomNode( preview );

	raw._domValue = domValue;
	raw._renderCallback = ( domElement: HTMLElement ) => {
		domElement.className = 'editor-diagram__preview';
		domElement.style.cssText = 'min-height:60px;padding:8px;';
		domElement.replaceChildren();
		if ( domValue ) {
			domElement.appendChild( domValue.cloneNode( true ) );
		}
		else if ( preview.html ) {
			domElement.innerHTML = preview.html;
		}
		else {
			domElement.textContent = preview.text;
		}
	};

	return raw;
}

function buildPreviewDomNode( preview: DiagramPreviewResult ): Node | null {
	if ( preview.domNode ) {
		return preview.domNode.cloneNode( true );
	}
	if ( typeof document === 'undefined' ) {
		return null;
	}
	const container = document.createElement( 'div' );
	container.innerHTML = preview.html || preview.text;
	return container.firstElementChild ?? document.createTextNode( preview.text );
}

// -- Data view helpers --

function createDataView(
	item: model.Element,
	api: conversion.DowncastConversionApi
): view.ViewElement {
	const diagramType = readStringAttribute( item, DIAGRAM_TYPE_ATTRIBUTE ) || DEFAULT_DIAGRAM_TYPE;
	const source = readStringAttribute( item, DIAGRAM_SOURCE_ATTRIBUTE );
	const language = readStringAttribute( item, DIAGRAM_LANGUAGE_ATTRIBUTE );

	// When a language attribute is present, use the <pre> fallback format
	// for clean round-tripping with the <pre data-diagram-language> upcast.
	if ( language ) {
		const pre = api.writer.createContainerElement( 'pre', {
			[ DIAGRAM_LANGUAGE_DATA_ATTRIBUTE ]: language,
		} );
		api.writer.append( pre, api.writer.createText( source ) );
		return pre;
	}

	const div = api.writer.createContainerElement( DIAGRAM_VIEW_TAG, {
		class: DIAGRAM_VIEW_CLASS,
		[ DIAGRAM_DATA_TYPE_ATTRIBUTE ]: diagramType,
	} );

	const code = api.writer.createContainerElement( 'code' );
	api.writer.append( code, api.writer.createText( source ) );
	api.writer.append( div, code );

	return div;
}

function updateDataView(
	viewElement: view.ViewElement,
	item: model.Element,
	api: conversion.DowncastConversionApi
): void {
	const diagramType = readStringAttribute( item, DIAGRAM_TYPE_ATTRIBUTE ) || DEFAULT_DIAGRAM_TYPE;
	const source = readStringAttribute( item, DIAGRAM_SOURCE_ATTRIBUTE );
	const language = readStringAttribute( item, DIAGRAM_LANGUAGE_ATTRIBUTE );

	api.writer.clear( viewElement );

	if ( language ) {
		// <pre> format: only set data-diagram-language
		api.writer.setAttribute( viewElement, DIAGRAM_LANGUAGE_DATA_ATTRIBUTE, language );
		api.writer.append( viewElement, api.writer.createText( source ) );
	} else {
		// <div> format: class + data-diagram-type + <code>
		api.writer.setAttribute( viewElement, 'class', DIAGRAM_VIEW_CLASS );
		api.writer.setAttribute( viewElement, DIAGRAM_DATA_TYPE_ATTRIBUTE, diagramType );
		const code = api.writer.createContainerElement( 'code' );
		api.writer.append( code, api.writer.createText( source ) );
		api.writer.append( viewElement, code );
	}
}

// -- Utility --

function extractCodeChildText( element: view.ViewElement ): string {
	for ( const child of element.getChildren() ) {
		if ( child instanceof view.ViewElement && child.name === 'code' ) {
			return collectViewText( child );
		}
	}
	return '';
}

function collectViewText( element: view.ViewElement ): string {
	let text = '';
	for ( const child of element.getChildren() ) {
		if ( child instanceof view.ViewText ) {
			text += child.data;
		}
		else if ( child instanceof view.ViewElement ) {
			text += collectViewText( child );
		}
	}
	return text;
}

function readStringAttribute( item: model.Element, name: string ): string {
	const value = item.getAttribute( name );
	return typeof value === 'string' ? value : '';
}

function normalizeDiagramType( value: unknown ): string {
	if ( typeof value !== 'string' ) {
		return DEFAULT_DIAGRAM_TYPE;
	}
	const trimmed = value.trim().toLowerCase();
	return trimmed || DEFAULT_DIAGRAM_TYPE;
}
