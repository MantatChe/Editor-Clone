// SPDX-License-Identifier: MIT

export function preserveTranslationWhitespace(source: string, translated: string): string {
	let output = translated;
	const leading = /^\s+/u.exec(source)?.[0] ?? '';
	const trailing = /\s+$/u.exec(source)?.[0] ?? '';
	if (leading && !output.startsWith(leading)) output = `${leading}${output.trimStart()}`;
	if (trailing && !output.endsWith(trailing)) output = `${output.trimEnd()}${trailing}`;
	return output;
}
