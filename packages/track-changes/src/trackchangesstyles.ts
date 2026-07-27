// SPDX-License-Identifier: MIT

const TRACK_CHANGES_STYLES_ID = 'editor-clone-track-changes-styles';

export function installTrackChangesStyles(doc: Document = document): void {
	if (typeof doc === 'undefined' || doc.getElementById(TRACK_CHANGES_STYLES_ID)) return;
	const style = doc.createElement('style');
	style.id = TRACK_CHANGES_STYLES_ID;
	style.textContent = `
.ck-editor__editable,
.ck-content {
	font-variant-ligatures: none;
}
`;
	doc.head.appendChild(style);
}

