// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import type { model } from '@editor-clone/engine';

export type ImageOptimizerAction = 'crop' | 'rotate' | 'flip' | 'mirror';

export interface ImageOptimizerContext {
	readonly editor: Editor;
	readonly image: model.Element;
	readonly src: string;
}

export interface ImageOptimizerResult {
	readonly src?: string;
}

export interface ImageOptimizer {
	crop?(
		context: ImageOptimizerContext,
	): Promise<ImageOptimizerResult | void | null> | ImageOptimizerResult | void | null;
	rotate?(
		context: ImageOptimizerContext,
		options?: { readonly degrees?: number },
	): Promise<ImageOptimizerResult | void | null> | ImageOptimizerResult | void | null;
	flip?(
		context: ImageOptimizerContext,
		options?: { readonly axis?: 'horizontal' | 'vertical' },
	): Promise<ImageOptimizerResult | void | null> | ImageOptimizerResult | void | null;
	mirror?(
		context: ImageOptimizerContext,
	): Promise<ImageOptimizerResult | void | null> | ImageOptimizerResult | void | null;
}

export type ImageOptimizerFactory = (context: ImageOptimizerContext) => ImageOptimizer | Promise<ImageOptimizer>;
