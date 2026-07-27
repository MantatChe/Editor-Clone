// SPDX-License-Identifier: MIT

export interface AdmonitionDefinition {
	readonly type: string;
	readonly title: string;
	readonly icon?: string;
}

export interface AdmonitionConfig {
	readonly definitions?: readonly AdmonitionDefinition[];
	readonly defaultType?: string;
}

export interface NormalizedAdmonitionDefinition {
	readonly type: string;
	readonly title: string;
	readonly icon?: string;
}

export interface NormalizedAdmonitionConfig {
	readonly definitions: readonly NormalizedAdmonitionDefinition[];
	readonly defaultType: string;
}

export const DEFAULT_ADMONITION_DEFINITIONS: readonly NormalizedAdmonitionDefinition[] = Object.freeze([
	{ type: 'note', title: 'Note', icon: 'ℹ' },
	{ type: 'tip', title: 'Tip', icon: '💡' },
	{ type: 'warning', title: 'Warning', icon: '⚠' },
	{ type: 'danger', title: 'Danger', icon: '!' },
	{ type: 'info', title: 'Info', icon: 'i' },
]);

export function readAdmonitionConfig(raw: unknown): NormalizedAdmonitionConfig {
	const user = raw && typeof raw === 'object' ? (raw as AdmonitionConfig) : {};
	const custom = (user.definitions ?? [])
		.map(normalizeDefinition)
		.filter((def): def is NormalizedAdmonitionDefinition => !!def);
	const merged = mergeDefinitions([...DEFAULT_ADMONITION_DEFINITIONS, ...custom]);
	const defaultType = normalizeType(user.defaultType) ?? 'note';
	return {
		definitions: merged,
		defaultType: merged.some(def => def.type === defaultType) ? defaultType : 'note',
	};
}

export function definitionForType(config: NormalizedAdmonitionConfig, type: string): NormalizedAdmonitionDefinition {
	return config.definitions.find(def => def.type === type) ?? { type, title: titleFromType(type) };
}

export function normalizeType(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return /^[a-z][a-z0-9_-]{0,39}$/.test(normalized) ? normalized : null;
}

function normalizeDefinition(value: AdmonitionDefinition): NormalizedAdmonitionDefinition | null {
	const type = normalizeType(value.type);
	if (!type) return null;
	const title = typeof value.title === 'string' && value.title.trim() ? value.title.trim() : titleFromType(type);
	const icon = typeof value.icon === 'string' && value.icon.trim() ? value.icon.trim().slice(0, 16) : undefined;
	return icon ? { type, title, icon } : { type, title };
}

function mergeDefinitions(
	definitions: readonly NormalizedAdmonitionDefinition[],
): readonly NormalizedAdmonitionDefinition[] {
	const byType = new Map<string, NormalizedAdmonitionDefinition>();
	for (const def of definitions) byType.set(def.type, def);
	return [...byType.values()];
}

function titleFromType(type: string): string {
	return type
		.split(/[-_]+/g)
		.filter(Boolean)
		.map(part => part.charAt(0).toUpperCase() + part.slice(1))
		.join(' ');
}
