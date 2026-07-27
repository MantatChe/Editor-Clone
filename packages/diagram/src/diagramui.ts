// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import DiagramEditing from './diagramediting.js';
import { DIAGRAM_COMMAND } from './constants.js';
import { type InsertDiagramCommandOptions } from './diagramcommand.js';
import DiagramDialogView from './diagramdialogview.js';

/** Registers the diagram toolbar component and its source editor dialog. */
export default class DiagramUI extends Plugin {
	static override readonly pluginName = 'DiagramUI';
	static override readonly requires = [ DiagramEditing ];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI( editor );
		const command = editor.commands.get( DIAGRAM_COMMAND );
		if ( !ui || !command ) {
			return;
		}

		ui.componentFactory.add( DIAGRAM_COMMAND, locale => {
			const dialogView = new DiagramDialogView( locale );
			dialogView.bind( 'isEnabled' ).to( command, 'isEnabled' );
			dialogView.bind( 'value' ).to( command, 'value' );

			dialogView.on( 'execute', ( _info, value ) => {
				if ( editor.editing.view.isComposing ) {
					return;
				}
				editor.execute( DIAGRAM_COMMAND, value as InsertDiagramCommandOptions );
			} );

			return dialogView;
		} );
	}
}
