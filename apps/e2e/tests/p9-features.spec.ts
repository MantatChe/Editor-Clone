// SPDX-License-Identifier: MIT

import { P9_FEATURE_MATRIX, P9_FEATURE_ROUNDS } from './helpers/feature-catalog-p9.js';
import { registerParseableFeatureMatrix } from './helpers/repeated-matrix.js';

registerParseableFeatureMatrix(`P9 feature matrix (${P9_FEATURE_ROUNDS} rounds)`, P9_FEATURE_ROUNDS, P9_FEATURE_MATRIX);
