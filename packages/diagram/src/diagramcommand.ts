// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	DEFAULT_DIAGRAM_TYPE,
	DIAGRAM_LANGUAGE_ATTRIBUTE,
	DIAGRAM_MODEL,
	DIAGRAM_SOURCE_ATTRIBUTE,
	DIAGRAM_TYPE_ATTRIBUTE,
} from './constants.js';

export interface InsertDiagramCommandOptions {
	/** The diagram source code (e.g. Mermaid syntax). */
	readonly source: string;
	/** The diagram type (e.g. 'flowchart', 'sequence', 'gantt'). */
	readonly diagramType?: string;
	/** The diagram language (e.g. 'mermaid', 'graphviz'). When set, data downcast uses <pre> format. */
	readonly language?: string;
}

/**
 * Command for inserting or updating a diagram block element.
 *
 * Takes `{ source, diagramType? }` and inserts a new diagram block, or
 * updates the currently selected one.
 */
export default class InsertDiagramCommand extends Command {
	override execute( options: InsertDiagramCommandOptions ): void {
		const editor = this.editor;
		if ( !editor ) {
			return;
		}

		const source = options.source;
		const diagramType = normalizeDiagramType( options.diagramType || options.language );
		const language = options.language;

		if ( !source || !source.trim() ) {
			return;
		}

		editor.model.change( writer => {
			// If a diagram is already selected, update it.
			const selected = findSelectedDiagramElement( editor.model.selection );
			if ( selected ) {
				writer.setAttribute( DIAGRAM_SOURCE_ATTRIBUTE, source, selected );
				writer.setAttribute( DIAGRAM_TYPE_ATTRIBUTE, diagramType, selected );
				if ( language ) writer.setAttribute( DIAGRAM_LANGUAGE_ATTRIBUTE, language, selected );
				writer.setSelection( writer.createPositionAfter( selected ) );
				return;
			}

			// Find position for insertion.
			const position = findInsertionPosition( editor.model, editor.model.selection, writer );
			if ( !position ) {
				return;
			}

			const attrs: Record<string, string> = {
				[ DIAGRAM_SOURCE_ATTRIBUTE ]: source,
				[ DIAGRAM_TYPE_ATTRIBUTE ]: diagramType,
			};
			if ( language ) attrs[ DIAGRAM_LANGUAGE_ATTRIBUTE ] = language;
			const diagram = writer.createElement( DIAGRAM_MODEL, attrs );
			writer.insert( diagram, position );
			writer.setSelection( writer.createPositionAfter( diagram ) );
		} );

		editor.editing.forceRender();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if ( !editor ) {
			return false;
		}

		// Enabled if a diagram is selected (update), or if we can insert one.
		if ( findSelectedDiagramElement( editor.model.selection ) ) {
			return true;
		}

		const root = editor.model.getRoot( 'main' );
		if ( root && editor.model.schema.checkChild( root, DIAGRAM_MODEL ) ) {
			return true;
		}

		const position = editor.model.selection.getFirstPosition();
		const block = position ? findAncestorBlock( position.parent ) : null;
		return !!block?.parent && editor.model.schema.checkChild( block.parent, DIAGRAM_MODEL );
	}

	protected _getValue(): InsertDiagramCommandOptions | null {
		const editor = this.editor;
		if ( !editor ) {
			return null;
		}

		const selected = findSelectedDiagramElement( editor.model.selection );
		if ( !selected ) {
			return null;
		}

		return {
			source: readStringAttribute( selected, DIAGRAM_SOURCE_ATTRIBUTE ),
			diagramType: readStringAttribute( selected, DIAGRAM_TYPE_ATTRIBUTE ) || DEFAULT_DIAGRAM_TYPE,
		};
	}
}

/** Find a diagram element that is currently selected. */
export function findSelectedDiagramElement( selection: model.Selection ): model.Element | null {
	const selected = selection.getSelectedElement();
	if ( isDiagramElement( selected ) ) {
		return selected;
	}
	const position = selection.getFirstPosition();
	if ( position && isDiagramElement( position.parent ) ) {
		return position.parent;
	}
	return null;
}

function isDiagramElement( value: unknown ): value is model.Element {
	return value instanceof model.Element && value.name === DIAGRAM_MODEL;
}

function findInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer
): model.Position | null {
	const selected = selection.getSelectedElement();
	if (
		selected instanceof model.Element &&
		selected.parent &&
		document.schema.checkChild( selected.parent, DIAGRAM_MODEL )
	) {
		return writer.createPositionAfter( selected );
	}

	const position = selection.getFirstPosition();
	if ( position ) {
		const block = findAncestorBlock( position.parent );
		if ( block?.parent && document.schema.checkChild( block.parent, DIAGRAM_MODEL ) ) {
			return writer.createPositionAfter( block );
		}
	}

	const root = document.getRoot( 'main' );
	return root && document.schema.checkChild( root, DIAGRAM_MODEL )
		? writer.createPositionAt( root, 'end' )
		: null;
}

function findAncestorBlock( element: model.Element | model.DocumentFragment ): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = element;
	while ( current instanceof model.Element ) {
		if ( current.name === DIAGRAM_MODEL || current.name === 'paragraph' || /^heading/.test( current.name ) ) {
			return current;
		}
		current = current.parent;
	}
	return null;
}

function readStringAttribute( item: model.Element, name: string ): string {
	const value = item.getAttribute( name );
	return typeof value === 'string' ? value : '';
}

function normalizeDiagramType( value?: string ): string {
	if ( typeof value !== 'string' || !value.trim() ) {
		return DEFAULT_DIAGRAM_TYPE;
	}
	return value.trim().toLowerCase();
}
