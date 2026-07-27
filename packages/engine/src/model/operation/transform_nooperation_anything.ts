// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// NoOperation × * and * × NoOperation: identity pass-through.
// Registered by transform.ts.

import type { Operation } from './operation.js';
import type { TransformContext } from './transform.js';

export function handleNoopPassThrough(a: Operation, _b: Operation, _ctx: TransformContext): Operation[] {
	return [a.clone()];
}
