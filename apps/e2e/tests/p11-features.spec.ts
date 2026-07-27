// SPDX-License-Identifier: MIT

import { P11_FEATURE_MATRIX, P11_FEATURE_ROUNDS } from './helpers/feature-catalog-p11.js';
import { registerParseableFeatureMatrix } from './helpers/repeated-matrix.js';

registerParseableFeatureMatrix(
	`P11 feature matrix (${P11_FEATURE_ROUNDS} rounds)`,
	P11_FEATURE_ROUNDS,
	P11_FEATURE_MATRIX,
);
