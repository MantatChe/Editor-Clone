// SPDX-License-Identifier: MIT

const CLASS_TOKEN_RE = /^[A-Za-z0-9_-][A-Za-z0-9_:-]*$/;

export function normalizeClassList(value: unknown): string[] {
	const rawTokens = Array.isArray(value)
		? value.flatMap(item => (typeof item === 'string' ? item.split(/\s+/) : []))
		: typeof value === 'string'
			? value.split(/\s+/)
			: [];
	const out: string[] = [];
	const seen = new Set<string>();
	for (const raw of rawTokens) {
		const token = raw.trim();
		if (!token || !CLASS_TOKEN_RE.test(token) || seen.has(token)) continue;
		seen.add(token);
		out.push(token);
	}
	return out;
}

export function classesToString(classes: readonly string[]): string {
	return normalizeClassList([...classes]).join(' ');
}

export function includesAllClasses(classString: unknown, classes: readonly string[]): boolean {
	const current = new Set(normalizeClassList(classString));
	return classes.every(cls => current.has(cls));
}

export function addClasses(classString: unknown, classes: readonly string[]): string {
	const tokens = normalizeClassList(classString);
	const seen = new Set(tokens);
	for (const cls of normalizeClassList([...classes])) {
		if (seen.has(cls)) continue;
		seen.add(cls);
		tokens.push(cls);
	}
	return tokens.join(' ');
}

export function removeClasses(classString: unknown, classes: readonly string[]): string {
	const remove = new Set(normalizeClassList([...classes]));
	return normalizeClassList(classString)
		.filter(cls => !remove.has(cls))
		.join(' ');
}

export function replaceClasses(
	classString: unknown,
	classesToRemove: readonly string[],
	classesToAdd: readonly string[],
): string {
	return addClasses(removeClasses(classString, classesToRemove), classesToAdd);
}
