// SPDX-License-Identifier: MIT

export interface DetailsConfig {
	/** Serialize expanded/collapsed state as the standard `open` attribute. Defaults to false. */
	readonly serializeCollapsed?: boolean;
}

export function readDetailsConfig(raw: unknown): Required<DetailsConfig> {
	if (!raw || typeof raw !== 'object') return { serializeCollapsed: false };
	const config = raw as Partial<DetailsConfig>;
	return { serializeCollapsed: config.serializeCollapsed === true };
}
