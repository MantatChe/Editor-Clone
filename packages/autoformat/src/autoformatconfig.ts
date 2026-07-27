// SPDX-License-Identifier: MIT

export interface AutoformatFormatConfig {
	readonly bold?: boolean;
	readonly italic?: boolean;
	readonly code?: boolean;
	readonly heading?: boolean;
	readonly codeBlock?: boolean;
	readonly horizontalLine?: boolean;
	readonly blockQuote?: boolean;
	readonly todoList?: boolean;
	readonly bulletedList?: boolean;
	readonly numberedList?: boolean;
}

export interface AutoformatConfig {
	readonly enabled?: boolean;
	readonly formats?: AutoformatFormatConfig;
}

export interface ResolvedAutoformatConfig {
	readonly enabled: boolean;
	readonly formats: Required<AutoformatFormatConfig>;
}

export function readAutoformatConfig(config: unknown): ResolvedAutoformatConfig {
	const record = config && typeof config === 'object' && !Array.isArray(config) ? (config as AutoformatConfig) : {};
	const formats =
		record.formats && typeof record.formats === 'object' && !Array.isArray(record.formats)
			? (record.formats as AutoformatFormatConfig)
			: {};

	return {
		enabled: record.enabled !== false,
		formats: {
			bold: formats.bold !== false,
			italic: formats.italic !== false,
			code: formats.code !== false,
			heading: formats.heading !== false,
			codeBlock: formats.codeBlock !== false,
			horizontalLine: formats.horizontalLine !== false,
			blockQuote: formats.blockQuote !== false,
			todoList: formats.todoList !== false,
			bulletedList: formats.bulletedList !== false,
			numberedList: formats.numberedList !== false,
		},
	};
}

export function headingModelForMarkdownLevel(level: number): string | null {
	if (level < 1 || level > 6) return null;
	return `heading${level}`;
}
