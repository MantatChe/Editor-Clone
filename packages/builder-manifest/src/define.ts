// SPDX-License-Identifier: MIT

import type { FeatureManifestEntry, FeatureManifestRegistry } from './types.js';

export function defineFeatureManifest<const T extends FeatureManifestEntry>(manifest: T): T {
	return manifest;
}

export function defineFeatureManifestRegistry<const T extends FeatureManifestRegistry>(registry: T): T {
	return registry;
}
