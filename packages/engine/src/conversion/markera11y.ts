// SPDX-License-Identifier: MIT

import type ViewElement from '../view/element.js';
import type { DowncastWriter } from '../view/downcastwriter.js';

/**
 * WAI-ARIA surface that marker downcast handlers MUST apply when
 * materializing annotation boundaries for assistive tech.
 *
 * Feature plugins registering {@link ConversionHelpers.markerToElement}
 * should pass these attributes (via {@link applyMarkerA11yContract} or
 * equivalent) on every produced view element.
 *
 * @see https://www.w3.org/TR/wai-aria-1.2/#mark
 * @see https://www.w3.org/TR/wai-aria-1.2/#aria-live
 */
export interface MarkerA11yContract {
	readonly role: 'mark';
	readonly 'aria-label': string;
	readonly 'aria-live'?: 'polite' | 'assertive' | 'off';
}

/**
 * Apply the marker a11y contract to a materialized marker view element.
 */
export function applyMarkerA11yContract(
	writer: DowncastWriter,
	element: ViewElement,
	contract: MarkerA11yContract,
): void {
	writer.setAttribute(element, 'role', contract.role);
	writer.setAttribute(element, 'aria-label', contract['aria-label']);
	if (contract['aria-live'] !== undefined) {
		writer.setAttribute(element, 'aria-live', contract['aria-live']);
	}
}
