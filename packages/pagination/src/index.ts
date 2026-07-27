// SPDX-License-Identifier: MIT

export { default as Pagination } from './pagination.js';
export { default as PaginationEditing } from './paginationediting.js';
export { default as PaginationUI } from './paginationui.js';
export { default as PaginationCommand } from './paginationcommand.js';
export { default as PaginationController } from './paginationcontroller.js';
export { readPaginationSettings, type PaginationPageSettings } from './paginationconfig.js';
export {
	buildOverlayMetrics,
	buildMarginBands,
	computePageBreakOffsets,
	renderPaginationOverlay,
	type PaginationMarginBand,
	type PaginationOverlayMetrics,
} from './paginationlayout.js';
export { installPaginationStyles } from './paginationstyles.js';
export {
	PAGINATION_COMMAND,
	PAGINATION_OVERLAY_CLASS,
	PAGINATION_ROOT_CLASS,
	PAGINATION_STYLE_ID,
	DEFAULT_PAGE_WIDTH,
	DEFAULT_PAGE_HEIGHT,
	DEFAULT_MARGIN,
} from './constants.js';
