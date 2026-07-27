// SPDX-License-Identifier: MIT

export { default as ContentMinimap } from './contentminimap.js';
export { default as ContentMinimapEditing } from './minimapediting.js';
export { default as ContentMinimapUI } from './minimapui.js';
export { default as ContentMinimapCommand } from './minimapcommand.js';
export { default as ContentMinimapController } from './minimapcontroller.js';
export { readContentMinimapSettings, type ContentMinimapSettings } from './minimapconfig.js';
export {
	computeMinimapMetrics,
	renderMinimapPreview,
	scrollTopFromMinimapClick,
	updateViewportIndicator,
	type MinimapMetrics,
} from './minimaplayout.js';
export { installContentMinimapStyles } from './minimapstyles.js';
export {
	CONTENT_MINIMAP_COMMAND,
	CONTENT_MINIMAP_PANEL_CLASS,
	CONTENT_MINIMAP_STYLE_ID,
	DEFAULT_MINIMAP_PANEL_WIDTH,
} from './constants.js';
