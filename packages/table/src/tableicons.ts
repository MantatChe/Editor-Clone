// SPDX-License-Identifier: MIT

/** Clean-room inline SVG icons for the table toolbar. */
const SVG_OPEN = '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
const SVG_CLOSE = '</svg>';
const GRID =
	'<rect x="3" y="4" width="14" height="12" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
	'<path d="M3 8h14M3 12h14M8 4v12M12 4v12" fill="none" stroke="currentColor" stroke-width="1.2"/>';
const GEAR_DOT =
	'<circle cx="15" cy="5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M15 1.8v1M15 7v1M11.8 5h1M17 5h1" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>';

export const TABLE_ICON_SVG = SVG_OPEN + GRID + SVG_CLOSE;
export const INSERT_ROW_BELOW_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="4" width="11" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M3 8.5h11M8.5 4v9" fill="none" stroke="currentColor" stroke-width="1.1"/>' +
	'<path d="M8.5 15v3M7 16.5h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
	SVG_CLOSE;
export const INSERT_COLUMN_RIGHT_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="4" width="11" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M8.5 4v12M3 10h11" fill="none" stroke="currentColor" stroke-width="1.1"/>' +
	'<path d="M17 8.5v3M15.5 10h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
	SVG_CLOSE;
export const INSERT_COLUMN_LEFT_ICON_SVG =
	SVG_OPEN +
	'<rect x="6" y="4" width="11" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M11.5 4v12M6 10h11" fill="none" stroke="currentColor" stroke-width="1.1"/>' +
	'<path d="M3 8.5v3M1.5 10h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
	SVG_CLOSE;
export const DELETE_ROW_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="4" width="12" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M3 8h12M3 12h12M8.5 4v12" fill="none" stroke="currentColor" stroke-width="1.1"/>' +
	'<path d="M5.5 10h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
	SVG_CLOSE;
export const DELETE_COLUMN_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="4" width="12" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M7 4v12M11 4v12M3 10h12" fill="none" stroke="currentColor" stroke-width="1.1"/>' +
	'<path d="M7.5 10h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="rotate(90 11 10)"/>' +
	SVG_CLOSE;
export const MERGE_CELLS_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="5" width="14" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M10 5v10" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2 1.4"/>' +
	'<path d="M6.5 10h7M8.5 8l-2 2 2 2M11.5 8l2 2-2 2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>' +
	SVG_CLOSE;
export const SPLIT_CELL_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="5" width="14" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M10 5v10" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
	'<path d="M9 10H5.5M11 10h3.5M6.8 8.2 5 10l1.8 1.8M13.2 8.2 15 10l-1.8 1.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>' +
	SVG_CLOSE;
export const TABLE_PROPERTIES_ICON_SVG = SVG_OPEN + GRID + GEAR_DOT + SVG_CLOSE;
export const CELL_PROPERTIES_ICON_SVG =
	SVG_OPEN +
	'<rect x="4" y="5" width="9" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
	GEAR_DOT +
	SVG_CLOSE;
export const RESIZE_COLUMN_ICON_SVG =
	SVG_OPEN +
	'<path d="M4 5v10M16 5v10M7 10h6M7 10l2-2M7 10l2 2M13 10l-2-2M13 10l-2 2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
	SVG_CLOSE;
export const CAPTION_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="4" width="14" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
	'<path d="M5 16h10M6 8h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
	SVG_CLOSE;
export const LAYOUT_TABLE_ICON_SVG =
	SVG_OPEN +
	'<rect x="3" y="4" width="14" height="12" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 1.5"/>' +
	'<path d="M3 10h14M10 4v12" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2 1.5"/>' +
	SVG_CLOSE;
