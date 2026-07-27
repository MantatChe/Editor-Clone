// SPDX-License-Identifier: MIT

const STYLE_ID = 'editor-clone-rich-embed-card-styles';

const CSS = `
.rich-embed-card.editor-rich-embed-card {
	display: grid;
	grid-template-columns: minmax(0, 9rem) minmax(0, 1fr);
	gap: 0.85rem;
	align-items: stretch;
	padding: 0.85rem;
	border: 1px solid rgba(15,23,42,.14);
	border-radius: 0.65rem;
	background: #ffffff;
	box-shadow: 0 8px 26px rgba(15,23,42,.08);
	font: 14px/1.4 system-ui, sans-serif;
}
.rich-embed-card.editor-rich-embed-card .rich-embed-card__image {
	width: 100%;
	height: 100%;
	min-height: 5.5rem;
	object-fit: cover;
	border-radius: 0.5rem;
	background: #e2e8f0;
}
.rich-embed-card.editor-rich-embed-card .rich-embed-card__body {
	display: grid;
	gap: 0.25rem;
	align-content: center;
	min-width: 0;
}
.rich-embed-card.editor-rich-embed-card .rich-embed-card__provider {
	color: #64748b;
	font-size: 0.78rem;
	font-weight: 700;
	letter-spacing: .04em;
	text-transform: uppercase;
}
.rich-embed-card.editor-rich-embed-card .rich-embed-card__title {
	color: #0f172a;
	font-size: 1rem;
	font-weight: 700;
	text-decoration: none;
	overflow-wrap: anywhere;
}
.rich-embed-card.editor-rich-embed-card .rich-embed-card__description {
	margin: 0;
	color: #334155;
	overflow-wrap: anywhere;
}
.rich-embed-card.editor-rich-embed-card .rich-embed-card__url {
	color: #64748b;
	font-size: 0.78rem;
	overflow-wrap: anywhere;
}
.editor-rich-embed-card-widget {
	outline: 1px solid rgba(99,102,241,.22);
}
`;

export function installRichEmbedCardStyles(): void {
	if (typeof document === 'undefined') return;
	if (document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
}
