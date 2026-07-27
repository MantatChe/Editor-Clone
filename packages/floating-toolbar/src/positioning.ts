// SPDX-License-Identifier: MIT

import type { FloatingToolbarAnchor, FloatingToolbarPosition } from './types.js';

const VIEWPORT_MARGIN = 8;
const DEFAULT_OFFSET = 8;

export interface FloatingToolbarGeometryInput extends FloatingToolbarAnchor {
	readonly panelWidth: number;
	readonly panelHeight: number;
	readonly containerScrollLeft?: number;
	readonly containerScrollTop?: number;
}

/**
 * Computes collision-aware bubble coordinates relative to the configured container.
 */
export function positionFloatingToolbar(input: FloatingToolbarGeometryInput): FloatingToolbarPosition {
	const offset = normalizeOffset(input.offset);
	const panelWidth = Math.max(0, input.panelWidth);
	const panelHeight = Math.max(0, input.panelHeight);
	const scaleX = normalizeViewportScale(input.viewportScaleX);
	const scaleY = normalizeViewportScale(input.viewportScaleY);
	const rect = scaleRect(input.rect, scaleX, scaleY);
	const containerRect = scaleRect(input.containerRect, scaleX, scaleY);
	const viewportWidth = Math.max(VIEWPORT_MARGIN * 2, input.viewportWidth / scaleX);
	const viewportHeight = Math.max(VIEWPORT_MARGIN * 2, input.viewportHeight / scaleY);
	const reservedTop = Math.max(
		VIEWPORT_MARGIN,
		Math.min(
			input.reservedTop === undefined ? VIEWPORT_MARGIN : input.reservedTop / scaleY,
			viewportHeight - VIEWPORT_MARGIN,
		),
	);

	const desiredLeft = rect.left + rect.width / 2 - panelWidth / 2;
	const horizontalBounds = intersectHorizontalBounds(
		VIEWPORT_MARGIN,
		viewportWidth - VIEWPORT_MARGIN,
		containerRect.left + VIEWPORT_MARGIN,
		containerRect.right - VIEWPORT_MARGIN,
	);
	const viewportLeft = clamp(desiredLeft, horizontalBounds.left, horizontalBounds.right - panelWidth);

	const topCandidate = rect.top - panelHeight - offset;
	const bottomCandidate = rect.bottom + offset;
	const hasRoomAbove = topCandidate >= reservedTop;
	const hasRoomBelow = bottomCandidate + panelHeight <= viewportHeight - VIEWPORT_MARGIN;
	const placement: FloatingToolbarPosition['placement'] = hasRoomAbove || !hasRoomBelow ? 'top' : 'bottom';
	const viewportTop =
		placement === 'top'
			? clamp(topCandidate, reservedTop, Math.max(reservedTop, viewportHeight - panelHeight - VIEWPORT_MARGIN))
			: clamp(
					bottomCandidate,
					VIEWPORT_MARGIN,
					Math.max(VIEWPORT_MARGIN, viewportHeight - panelHeight - VIEWPORT_MARGIN),
				);

	return {
		left: Math.round(viewportLeft - containerRect.left + (input.containerScrollLeft ?? 0)),
		top: Math.round(viewportTop - containerRect.top + (input.containerScrollTop ?? 0)),
		placement,
	};
}

export function normalizeOffset(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(64, value) : DEFAULT_OFFSET;
}

function clamp(value: number, min: number, max: number): number {
	if (max < min) return min;
	return Math.max(min, Math.min(max, value));
}

function intersectHorizontalBounds(
	viewportLeft: number,
	viewportRight: number,
	containerLeft: number,
	containerRight: number,
): { readonly left: number; readonly right: number } {
	const left = Math.max(viewportLeft, containerLeft);
	const right = Math.min(viewportRight, containerRight);
	if (right < left) return { left, right: left };
	return { left, right };
}

function normalizeViewportScale(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
}

function scaleRect(rect: DOMRectReadOnly, scaleX: number, scaleY: number): DOMRectReadOnly {
	return {
		x: rect.x / scaleX,
		y: rect.y / scaleY,
		left: rect.left / scaleX,
		right: rect.right / scaleX,
		top: rect.top / scaleY,
		bottom: rect.bottom / scaleY,
		width: rect.width / scaleX,
		height: rect.height / scaleY,
		toJSON: () => rect.toJSON?.() ?? {},
	};
}
