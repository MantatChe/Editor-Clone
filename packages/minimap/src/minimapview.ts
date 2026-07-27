// SPDX-License-Identifier: MIT

import type MinimapController from './minimapcontroller.js';
import type { MinimapConfig } from './minimapconfig.js';

const MINIMAP_CONTAINER_CLASS = 'ck-minimap';
const MINIMAP_CANVAS_CLASS = 'ck-minimap__canvas';
const MINIMAP_VIEWPORT_CLASS = 'ck-minimap__viewport';

/**
 * MinimapView creates and manages the minimap DOM elements.
 *
 * It renders:
 * - A fixed-position container panel.
 * - Coloured rectangles for each document block (via absolutely positioned divs).
 * - A viewport indicator rectangle showing the current scroll region.
 *
 * Mouse interactions:
 * - Click on the canvas → scroll to that document position.
 * - Drag the viewport indicator → scroll as the cursor moves.
 */
export default class MinimapView {
	private readonly _controller: MinimapController;
	private _container: HTMLElement | null = null;
	private _canvas: HTMLElement | null = null;
	private _viewport: HTMLElement | null = null;
	private _isDragging = false;
	private _dragStartY = 0;
	private _dragStartScrollTop = 0;
	private _styleElement: HTMLStyleElement | null = null;

	// Bound handlers for cleanup.
	private readonly _onMouseDown = this._handleMouseDown.bind(this);
	private readonly _onMouseMove = this._handleMouseMove.bind(this);
	private readonly _onMouseUp = this._handleMouseUp.bind(this);
	private readonly _onCanvasClick = this._handleCanvasClick.bind(this);

	constructor(controller: MinimapController) {
		this._controller = controller;
	}

	/**
	 * Build the minimap DOM and attach it next to the editor's editable area.
	 * Injects scoped CSS into the document head.
	 */
	mount(anchorElement: HTMLElement): void {
		this._injectStyles();

		const config = this._controller.config;

		// Container
		const container = document.createElement('div');
		container.className = MINIMAP_CONTAINER_CLASS;
		container.style.width = `${config.width}px`;
		container.style[config.position === 'left' ? 'left' : 'right'] = '0';
		this._container = container;

		// Canvas (block rectangles are rendered here)
		const canvas = document.createElement('div');
		canvas.className = MINIMAP_CANVAS_CLASS;
		canvas.addEventListener('click', this._onCanvasClick);
		this._canvas = canvas;
		container.appendChild(canvas);

		// Viewport indicator
		const viewport = document.createElement('div');
		viewport.className = MINIMAP_VIEWPORT_CLASS;
		viewport.addEventListener('mousedown', this._onMouseDown);
		this._viewport = viewport;
		container.appendChild(viewport);

		// Global listeners for drag.
		document.addEventListener('mousemove', this._onMouseMove);
		document.addEventListener('mouseup', this._onMouseUp);

		anchorElement.appendChild(container);

		// Wire up layout changes.
		this._controller.onLayoutChange(() => this.render());
	}

	/**
	 * Re-render all block rectangles and the viewport indicator based on the
	 * current controller state.
	 */
	render(): void {
		if (!this._canvas || !this._viewport || !this._container) return;

		const { blocks, contentHeight, viewportTop, viewportHeight, config } = this._controller;
		const scale = config.scale;

		// Clear previous blocks.
		this._canvas.innerHTML = '';

		// Scaled canvas height.
		const scaledHeight = contentHeight * scale;
		this._canvas.style.height = `${scaledHeight}px`;

		// Render each block as a coloured div.
		for (const block of blocks) {
			const el = document.createElement('div');
			el.style.position = 'absolute';
			el.style.left = '4px';
			el.style.right = '4px';
			el.style.top = `${block.top * scale}px`;
			el.style.height = `${Math.max(1, block.height * scale)}px`;
			el.style.backgroundColor = block.colour;
			el.style.borderRadius = '1px';
			el.style.opacity = '0.7';
			this._canvas.appendChild(el);
		}

		// Viewport indicator.
		const scaledViewportTop = viewportTop * scale;
		const scaledViewportHeight = Math.max(8, viewportHeight * scale);
		this._viewport.style.top = `${scaledViewportTop}px`;
		this._viewport.style.height = `${scaledViewportHeight}px`;
	}

	/**
	 * Toggle visibility of the minimap panel.
	 */
	setVisible(visible: boolean): void {
		if (this._container) {
			this._container.style.display = visible ? '' : 'none';
		}
	}

	/**
	 * Remove all DOM elements and event listeners.
	 */
	destroy(): void {
		document.removeEventListener('mousemove', this._onMouseMove);
		document.removeEventListener('mouseup', this._onMouseUp);

		if (this._canvas) {
			this._canvas.removeEventListener('click', this._onCanvasClick);
		}
		if (this._viewport) {
			this._viewport.removeEventListener('mousedown', this._onMouseDown);
		}

		this._container?.remove();
		this._styleElement?.remove();

		this._container = null;
		this._canvas = null;
		this._viewport = null;
		this._styleElement = null;
	}

	// ── Mouse handlers ──────────────────────────────────────────────────

	private _handleCanvasClick(event: MouseEvent): void {
		if (this._isDragging) return;

		const canvas = this._canvas;
		if (!canvas) return;

		const rect = canvas.getBoundingClientRect();
		const clickY = event.clientY - rect.top;
		this._controller.scrollToScaledY(clickY);
	}

	private _handleMouseDown(event: MouseEvent): void {
		event.preventDefault();
		event.stopPropagation();
		this._isDragging = true;
		this._dragStartY = event.clientY;
		this._dragStartScrollTop = this._controller.viewportTop * this._controller.config.scale;
		if (this._viewport) {
			this._viewport.style.cursor = 'grabbing';
		}
	}

	private _handleMouseMove(event: MouseEvent): void {
		if (!this._isDragging) return;
		const deltaY = event.clientY - this._dragStartY;
		const newScaledTop = this._dragStartScrollTop + deltaY;
		this._controller.scrollByDrag(Math.max(0, newScaledTop));
	}

	private _handleMouseUp(): void {
		if (!this._isDragging) return;
		this._isDragging = false;
		if (this._viewport) {
			this._viewport.style.cursor = '';
		}
	}

	// ── Style injection ─────────────────────────────────────────────────

	private _injectStyles(): void {
		if (this._styleElement) return;
		const style = document.createElement('style');
		style.setAttribute('data-editor-minimap', '');
		style.textContent = buildMinimapCSS(this._controller.config);
		document.head.appendChild(style);
		this._styleElement = style;
	}
}

function buildMinimapCSS(config: MinimapConfig): string {
	return `
.${MINIMAP_CONTAINER_CLASS} {
	position: absolute;
	top: 0;
	${config.position === 'left' ? 'left: 0;' : 'right: 0;'}
	width: ${config.width}px;
	height: 100%;
	background: rgba(30, 30, 30, 0.85);
	overflow: hidden;
	z-index: 100;
	user-select: none;
	transition: opacity 0.2s ease;
	border-${config.position === 'left' ? 'right' : 'left'}: 1px solid rgba(255, 255, 255, 0.08);
}

.${MINIMAP_CANVAS_CLASS} {
	position: relative;
	width: 100%;
	cursor: pointer;
}

.${MINIMAP_VIEWPORT_CLASS} {
	position: absolute;
	left: 0;
	right: 0;
	background: rgba(100, 149, 237, 0.25);
	border: 1px solid rgba(100, 149, 237, 0.5);
	border-radius: 2px;
	cursor: grab;
	transition: top 0.08s ease-out;
	z-index: 1;
}

.${MINIMAP_VIEWPORT_CLASS}:hover {
	background: rgba(100, 149, 237, 0.35);
}
`;
}
