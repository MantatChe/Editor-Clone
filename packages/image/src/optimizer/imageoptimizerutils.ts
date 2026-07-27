// SPDX-License-Identifier: MIT

import { findSelectedBlockImage } from '../link/imagelinkutils.js';
import type {
	ImageOptimizer,
	ImageOptimizerAction,
	ImageOptimizerContext,
	ImageOptimizerResult,
} from './imageoptimizertypes.js';

export async function invokeImageOptimizerAction(
	optimizer: ImageOptimizer,
	action: ImageOptimizerAction,
	context: ImageOptimizerContext,
): Promise<ImageOptimizerResult | void | null> {
	switch (action) {
		case 'crop':
			return optimizer.crop?.(context) ?? null;
		case 'rotate':
			return optimizer.rotate?.(context, { degrees: 90 }) ?? null;
		case 'flip':
			return optimizer.flip?.(context, { axis: 'horizontal' }) ?? null;
		case 'mirror':
			return optimizer.mirror?.(context) ?? null;
		default:
			return null;
	}
}

export { findSelectedBlockImage as findSelectedBlockImageForOptimizer };
