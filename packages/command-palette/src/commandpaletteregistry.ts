// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { translate } from '@editor-clone/ui';
import {
	COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS,
	COMMAND_PALETTE_REGISTRY_PLUGIN,
	DEFAULT_COMMAND_PALETTE_MAX_RESULTS,
} from './constants.js';
import { BUILTIN_COMMAND_PALETTE_ACTIONS } from './builtincommands.js';
import type {
	CommandPaletteActionDefinition,
	CommandPaletteConfig,
	CommandPaletteConfigInput,
	CommandPaletteResolvedAction,
	CommandPaletteSearchResult,
} from './types.js';

/** Stores command-palette actions contributed by host applications and plugins. */
export default class CommandPaletteRegistry extends Plugin {
	static override readonly pluginName = COMMAND_PALETTE_REGISTRY_PLUGIN;

	private readonly _actions = new Map<string, CommandPaletteActionDefinition>();

	add(action: CommandPaletteActionDefinition): void {
		this._actions.set(normalizeActionId(action.id), normalizeActionDefinition(action));
	}

	remove(id: string): boolean {
		return this._actions.delete(normalizeActionId(id));
	}

	clear(): void {
		this._actions.clear();
	}

	getDefinitions(): CommandPaletteActionDefinition[] {
		return [...this._actions.values()];
	}

	resolveActions(): CommandPaletteResolvedAction[] {
		const config = normalizedConfig(this.editor.config.get('commandPalette'));
		const featureFlags = normalizedFeatureFlags(config.featureFlags);
		const definitions = mergeDefinitions([
			...BUILTIN_COMMAND_PALETTE_ACTIONS,
			...this.getDefinitions(),
			...(Array.isArray(config.actions) ? config.actions : []),
		]);
		const actions: CommandPaletteResolvedAction[] = [];
		for (const definition of definitions) {
			const action = resolveAction(this.editor, definition, featureFlags);
			if (action) actions.push(action);
		}
		return actions.sort(compareActions);
	}

	search(query: string, maxResults = DEFAULT_COMMAND_PALETTE_MAX_RESULTS): CommandPaletteSearchResult[] {
		return filterCommandPaletteActions(this.resolveActions(), query, maxResults);
	}

	override destroy(): void {
		this.clear();
		super.destroy();
	}
}

export function readCommandPaletteConfig(input: unknown): false | CommandPaletteConfig {
	if (input === false) return false;
	return normalizedConfig(input);
}

export function filterCommandPaletteActions(
	actions: readonly CommandPaletteResolvedAction[],
	query: string,
	maxResults = DEFAULT_COMMAND_PALETTE_MAX_RESULTS,
): CommandPaletteSearchResult[] {
	const normalizedQuery = normalizeSearchText(query);
	const limit = normalizeMaxResults(maxResults);
	const results: CommandPaletteSearchResult[] = [];
	for (const action of actions) {
		const score = scoreCommandPaletteAction(action, normalizedQuery);
		if (score > Number.NEGATIVE_INFINITY) results.push({ action, score });
	}
	return results.sort(compareSearchResults).slice(0, limit);
}

export function scoreCommandPaletteAction(action: CommandPaletteResolvedAction, normalizedQuery: string): number {
	const base = action.priority + (action.isEnabled ? 8 : 0);
	if (!normalizedQuery) return base;
	const label = normalizeSearchText(action.label);
	const id = normalizeSearchText(action.id);
	const group = normalizeSearchText(action.group);
	const keywords = action.keywords.map(normalizeSearchText);
	const haystacks = [label, id, group, ...keywords];

	if (label === normalizedQuery) return base + 1000;
	if (label.startsWith(normalizedQuery)) return base + 800;
	if (id === normalizedQuery) return base + 720;
	if (keywords.some(keyword => keyword === normalizedQuery)) return base + 650;
	if (keywords.some(keyword => keyword.startsWith(normalizedQuery))) return base + 560;
	if (haystacks.some(text => text.includes(normalizedQuery))) return base + 320;

	const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
	if (tokens.length > 1 && tokens.every(token => haystacks.some(text => text.includes(token)))) return base + 220;
	return Number.NEGATIVE_INFINITY;
}

export function humanizeCommandId(commandName: string): string {
	return commandName
		.replace(/^command:/, '')
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/[._:-]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/^./, first => first.toUpperCase());
}

function normalizedConfig(input: unknown): CommandPaletteConfig {
	const config = (input ?? {}) as CommandPaletteConfigInput;
	if (config === false || !config) return {};
	return config;
}

function normalizedFeatureFlags(input: CommandPaletteConfig['featureFlags']): Readonly<Record<string, boolean>> {
	return { ...COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS, ...(input ?? {}) };
}

function normalizeActionDefinition(action: CommandPaletteActionDefinition): CommandPaletteActionDefinition {
	return {
		...action,
		id: normalizeActionId(action.id),
		label: String(action.label || humanizeCommandId(action.id)).trim() || action.id,
		group: action.group ?? 'Plugin',
		keywords: [...(action.keywords ?? [])].filter(keyword => typeof keyword === 'string' && keyword.trim()),
		priority: normalizePriority(action.priority),
		commandArgs: [...(action.commandArgs ?? [])],
	};
}

function normalizeActionId(id: string): string {
	return String(id).trim();
}

function normalizePriority(priority: unknown): number {
	return typeof priority === 'number' && Number.isFinite(priority) ? priority : 0;
}

function resolveAction(
	editor: Editor,
	definition: CommandPaletteActionDefinition,
	featureFlags: Readonly<Record<string, boolean>>,
): CommandPaletteResolvedAction | null {
	const normalized = normalizeActionDefinition(definition);
	if (!normalized.id) return null;
	if (normalized.feature && featureFlags[normalized.feature] === false) return null;

	const commandName = normalized.commandName;
	const command = commandName ? editor.commands.get(commandName) : undefined;
	if (commandName && !command) return null;

	let isEnabled = true;
	if (command) {
		command.refresh();
		isEnabled = command.isEnabled;
	}
	if (normalized.isEnabled) isEnabled = isEnabled && normalized.isEnabled(editor);

	const execute = (): unknown => {
		if (editor.editing.view.isComposing) return undefined;
		if (normalized.execute) return normalized.execute(editor);
		if (commandName) return editor.execute(commandName, ...(normalized.commandArgs ?? []));
		return undefined;
	};

	const translatedLabel = translate(editor.locale, normalized.label);
	const translatedGroup = translate(editor.locale, normalized.group ?? 'Plugin');

	return {
		id: normalized.id,
		label: translatedLabel,
		group: translatedGroup,
		keywords: [
			...(normalized.keywords ?? []),
			normalized.label,
			normalized.group ?? 'Plugin',
			translatedLabel,
			translatedGroup,
		],
		feature: normalized.feature,
		priority: normalizePriority(normalized.priority),
		isEnabled,
		execute,
	};
}

function mergeDefinitions(definitions: readonly CommandPaletteActionDefinition[]): CommandPaletteActionDefinition[] {
	const out = new Map<string, CommandPaletteActionDefinition>();
	for (const definition of definitions) {
		const normalized = normalizeActionDefinition(definition);
		if (normalized.id) out.set(normalized.id, normalized);
	}
	return [...out.values()];
}

function normalizeSearchText(input: string): string {
	return input
		.toLowerCase()
		.replace(/[^a-z0-9\u00c0-\uffff]+/g, ' ')
		.trim();
}

function normalizeMaxResults(input: unknown): number {
	const value =
		typeof input === 'number' && Number.isFinite(input) ? Math.trunc(input) : DEFAULT_COMMAND_PALETTE_MAX_RESULTS;
	return Math.min(50, Math.max(1, value));
}

function compareActions(a: CommandPaletteResolvedAction, b: CommandPaletteResolvedAction): number {
	return (
		b.priority - a.priority ||
		a.group.localeCompare(b.group) ||
		a.label.localeCompare(b.label) ||
		a.id.localeCompare(b.id)
	);
}

function compareSearchResults(a: CommandPaletteSearchResult, b: CommandPaletteSearchResult): number {
	return b.score - a.score || compareActions(a.action, b.action);
}
