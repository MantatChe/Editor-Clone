// SPDX-License-Identifier: MIT

import { P12_FEATURE_MATRIX, P12_FEATURE_ROUNDS } from './helpers/feature-catalog-p12.js';
import { registerParseableFeatureMatrix } from './helpers/repeated-matrix.js';

registerParseableFeatureMatrix(
	`P12 feature matrix (${P12_FEATURE_ROUNDS} rounds)`,
	P12_FEATURE_ROUNDS,
	P12_FEATURE_MATRIX,
);
