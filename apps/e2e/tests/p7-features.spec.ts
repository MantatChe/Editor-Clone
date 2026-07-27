// SPDX-License-Identifier: MIT

import { P7_FEATURE_MATRIX, P7_FEATURE_ROUNDS } from './helpers/feature-catalog-p7.js';
import { registerParseableFeatureMatrix } from './helpers/repeated-matrix.js';

registerParseableFeatureMatrix(`P7 feature matrix (${P7_FEATURE_ROUNDS} rounds)`, P7_FEATURE_ROUNDS, P7_FEATURE_MATRIX);
