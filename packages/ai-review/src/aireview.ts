// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AiReviewEditing from './aireviewediting.js';

/** Convenience plugin loading AI review commands and inline review infrastructure. */
export default class AiReview extends Plugin {
	static override readonly pluginName = 'AiReview';
	static override readonly requires = [AiReviewEditing];
}
