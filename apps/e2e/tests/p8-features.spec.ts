// SPDX-License-Identifier: MIT

import { P8_FEATURE_MATRIX, P8_FEATURE_ROUNDS } from './helpers/feature-catalog-p8.js';
import { registerParseableFeatureMatrix } from './helpers/repeated-matrix.js';

registerParseableFeatureMatrix(`P8 feature matrix (${P8_FEATURE_ROUNDS} rounds)`, P8_FEATURE_ROUNDS, P8_FEATURE_MATRIX);
