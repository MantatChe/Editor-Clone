// SPDX-License-Identifier: MIT

import { P10_COMBINATION_MATRIX, P10_FEATURE_MATRIX, P10_FEATURE_ROUNDS } from './helpers/feature-catalog-p10.js';
import { registerParseableFeatureMatrix } from './helpers/repeated-matrix.js';

registerParseableFeatureMatrix(
	`P10 feature matrix (${P10_FEATURE_ROUNDS} rounds)`,
	P10_FEATURE_ROUNDS,
	P10_FEATURE_MATRIX,
);
registerParseableFeatureMatrix(
	`P10 input combinations (${P10_FEATURE_ROUNDS} rounds)`,
	P10_FEATURE_ROUNDS,
	P10_COMBINATION_MATRIX,
);
