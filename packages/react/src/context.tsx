// SPDX-License-Identifier: MIT

import * as React from 'react';
import type { HeadlessEditor } from '@editor-clone/headless-editor';

export const HeadlessEditorContext = React.createContext<HeadlessEditor | null>(null);

export interface HeadlessEditorProviderProps {
	readonly editor: HeadlessEditor | null;
	readonly children?: React.ReactNode;
}

export function HeadlessEditorProvider({ editor, children }: HeadlessEditorProviderProps): React.ReactElement {
	return <HeadlessEditorContext.Provider value={editor}>{children}</HeadlessEditorContext.Provider>;
}

export function useHeadlessEditorInstance(): HeadlessEditor | null {
	return React.useContext(HeadlessEditorContext);
}
