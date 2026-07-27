// SPDX-License-Identifier: MIT

export interface ThemeTokens {
	readonly buttonBackground: string;
	readonly buttonOnBackground: string;
	readonly buttonOnBorder: string;
	readonly buttonBorder: string;
	readonly buttonText: string;
	readonly buttonDisabledOpacity: string;
	readonly panelBackground: string;
	readonly panelBorder: string;
	readonly panelShadow: string;
	readonly borderRadius: string;
	readonly focusOutline: string;
	readonly contentBackground: string;
	readonly contentText: string;
}

export const DEFAULT_THEME_TOKENS: ThemeTokens = Object.freeze({
	buttonBackground: '#fff',
	buttonOnBackground: '#d7e9ff',
	buttonOnBorder: '#1e5eff',
	buttonBorder: '#ccced1',
	buttonText: '#222',
	buttonDisabledOpacity: '0.55',
	panelBackground: '#fff',
	panelBorder: '#ccced1',
	panelShadow: '0 6px 20px rgba(0,0,0,0.15)',
	borderRadius: '4px',
	focusOutline: '2px solid #1e88e5',
	contentBackground: '#fff',
	contentText: '#222',
});

export const DARK_THEME_TOKENS: ThemeTokens = Object.freeze({
	buttonBackground: '#24272d',
	buttonOnBackground: '#164a7b',
	buttonOnBorder: '#70b7ff',
	buttonBorder: '#555b66',
	buttonText: '#f3f5f7',
	buttonDisabledOpacity: '0.55',
	panelBackground: '#202329',
	panelBorder: '#555b66',
	panelShadow: '0 8px 26px rgba(0,0,0,0.45)',
	borderRadius: '4px',
	focusOutline: '2px solid #70b7ff',
	contentBackground: '#17191d',
	contentText: '#f3f5f7',
});

export type ThemeTokenName = keyof ThemeTokens;

export type EditorThemePreset = 'light' | 'bright' | 'dark';
export type EditorThemeMode = 'light' | 'dark';

export interface EditorThemeStylesheet {
	readonly href: string;
	readonly media?: string;
	readonly integrity?: string;
	readonly crossOrigin?: 'anonymous' | 'use-credentials';
	readonly referrerPolicy?: ReferrerPolicy;
	readonly nonce?: string;
}

export type EditorThemeStylesheetConfig = string | EditorThemeStylesheet;

export interface EditorThemeDefinition {
	readonly name: string;
	readonly mode?: EditorThemeMode;
	readonly tokens?: Partial<ThemeTokens>;
	readonly uiStylesheet?: EditorThemeStylesheetConfig | null;
	readonly contentStylesheet?: EditorThemeStylesheetConfig | null;
}

export type EditorThemeConfig = EditorThemePreset | EditorThemeDefinition;

export interface ResolvedEditorTheme {
	readonly name: string;
	readonly mode: EditorThemeMode;
	readonly tokens: ThemeTokens;
	readonly uiStylesheet: EditorThemeStylesheetConfig | null;
	readonly contentStylesheet: EditorThemeStylesheetConfig | null;
}

export const LIGHT_EDITOR_THEME: ResolvedEditorTheme = Object.freeze({
	name: 'light',
	mode: 'light',
	tokens: DEFAULT_THEME_TOKENS,
	uiStylesheet: null,
	contentStylesheet: null,
});

export const DARK_EDITOR_THEME: ResolvedEditorTheme = Object.freeze({
	name: 'dark',
	mode: 'dark',
	tokens: DARK_THEME_TOKENS,
	uiStylesheet: null,
	contentStylesheet: null,
});

export function themeVar(name: ThemeTokenName): string {
	return `var(--editor-clone-${toKebab(name)}, ${DEFAULT_THEME_TOKENS[name]})`;
}

export function applyThemeTo(element: HTMLElement, tokens: Partial<ThemeTokens> = DEFAULT_THEME_TOKENS): void {
	for (const [name, value] of Object.entries(tokens) as [ThemeTokenName, string][]) {
		element.style.setProperty(`--editor-clone-${toKebab(name)}`, value);
	}
}

/** Resolves a built-in or integration-provided theme into a complete token set. */
export function resolveEditorTheme(config: EditorThemeConfig): ResolvedEditorTheme {
	if (typeof config === 'string') {
		if (config === 'dark') return DARK_EDITOR_THEME;
		if (config === 'light') return LIGHT_EDITOR_THEME;
		if (config === 'bright') {
			return Object.freeze({ ...LIGHT_EDITOR_THEME, name: 'bright' });
		}
		throw new Error(`Unknown editor theme preset: ${String(config)}`);
	}
	if (!config || typeof config !== 'object') {
		throw new Error('Editor theme must be a built-in preset or a theme definition.');
	}
	const name = typeof config.name === 'string' ? config.name.trim() : '';
	if (!name) throw new Error('Editor theme name must be a non-empty string.');
	const mode = config.mode ?? (name.toLowerCase() === 'dark' ? 'dark' : 'light');
	if (mode !== 'light' && mode !== 'dark') {
		throw new Error(`Unsupported editor theme mode: ${String(mode)}`);
	}
	const baseTokens = mode === 'dark' ? DARK_THEME_TOKENS : DEFAULT_THEME_TOKENS;
	return Object.freeze({
		name,
		mode,
		tokens: Object.freeze({ ...baseTokens, ...config.tokens }),
		uiStylesheet: config.uiStylesheet ?? null,
		contentStylesheet: config.contentStylesheet ?? null,
	});
}

function toKebab(value: string): string {
	return value.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`);
}
