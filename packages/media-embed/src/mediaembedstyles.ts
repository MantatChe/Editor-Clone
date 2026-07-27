// SPDX-License-Identifier: MIT

import { MEDIA_EMBED_CLASS, MEDIA_EMBED_STYLE_ID } from './constants.js';

const CSS = `
.media-embed.editor-media-embed {
	display: block;
	position: relative;
	max-width: 100%;
	margin: 0.9em auto;
}
.media-embed.editor-media-embed iframe {
	display: block;
	width: 100%;
	min-height: 220px;
	border: 0;
	background: #f5f5f5;
}
.media-embed.editor-media-embed .editor-media-embed-placeholder {
	display: flex;
	align-items: center;
	justify-content: center;
	min-height: 120px;
	color: #53606f;
	background: #f2f5f8;
	font: 600 13px/1.4 system-ui, sans-serif;
	text-transform: uppercase;
	letter-spacing: .04em;
}
.media-embed.media-embed-style-block {
	display: block;
	width: 100%;
	margin-left: auto;
	margin-right: auto;
}
.media-embed.media-embed-style-side {
	float: right;
	max-width: min(50%, 28rem);
	margin-left: 1.5em;
	margin-right: 0;
}
.media-embed.media-embed-style-align-left {
	margin-left: 0;
	margin-right: auto;
}
.media-embed.media-embed-style-align-center {
	margin-left: auto;
	margin-right: auto;
}
.media-embed.media-embed-style-align-right {
	margin-left: auto;
	margin-right: 0;
}

.media-embed.editor-audio-embed {
	display: grid;
	gap: 0.5rem;
	padding: 0.7rem;
	border: 1px solid rgba(0,0,0,.14);
	border-radius: 0.45rem;
	background: #fbfcfd;
}
.media-embed.editor-audio-embed .editor-audio-embed__summary {
	display: flex;
	gap: 0.5rem;
	align-items: baseline;
	font: 13px/1.35 system-ui, sans-serif;
}
.media-embed.editor-audio-embed .editor-audio-embed__label {
	font-weight: 700;
	text-transform: uppercase;
	letter-spacing: .04em;
	color: #334155;
}
.media-embed.editor-audio-embed .editor-audio-embed__meta {
	color: #475569;
	overflow-wrap: anywhere;
}
.media-embed.editor-audio-embed .editor-audio-embed__control {
	display: block;
	width: 100%;
}
.media-embed.editor-audio-embed .editor-audio-embed__placeholder {
	display: block;
	padding: 0.55rem 0.65rem;
	border-radius: 0.35rem;
	background: #eef2f7;
	color: #64748b;
	font: 12px/1.35 system-ui, sans-serif;
}
.editor-audio-embed-widget {
	outline: 1px solid rgba(30,136,229,.18);
}
.editor-media-embed-widget {
	outline: 1px solid rgba(0,0,0,.12);
}
`;

let installed = false;

export function installMediaEmbedStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(MEDIA_EMBED_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = MEDIA_EMBED_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}

export function mediaEmbedClassSelector(): string {
	return `.${MEDIA_EMBED_CLASS}`;
}
