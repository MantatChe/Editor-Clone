// SPDX-License-Identifier: MIT

export type RandomFn = () => number;

export function seeded(seed: number): RandomFn {
	let state = seed >>> 0;
	return () => {
		state = (state * 1_664_525 + 1_013_904_223) >>> 0;
		return state / 0x1_0000_0000;
	};
}

export function randomInt(rng: RandomFn, min: number, max: number): number {
	if (max <= min) return min;
	return min + Math.floor(rng() * (max - min + 1));
}

export function pickOne<T>(rng: RandomFn, items: readonly T[]): T {
	return items[Math.floor(rng() * items.length)]!;
}

export function weightedRandom<T extends { weight: number }>(items: readonly T[], rng: RandomFn): T {
	const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
	if (total <= 0) return items[0]!;
	let roll = rng() * total;
	for (const item of items) {
		roll -= Math.max(0, item.weight);
		if (roll <= 0) return item;
	}
	return items[items.length - 1]!;
}

const TYPE_WORDS = [
	'the',
	'quick',
	'brown',
	'fox',
	'jumps',
	'over',
	'a',
	'lazy',
	'dog',
	'hello',
	'world',
	'test',
	'typing',
	'fuzz',
	'editor',
	'line',
	'break',
	'word',
];

export function randomText(rng: RandomFn, maxWords = 4): string {
	const count = randomInt(rng, 1, maxWords);
	const parts: string[] = [];
	for (let i = 0; i < count; i++) {
		parts.push(pickOne(rng, TYPE_WORDS));
	}
	return `${parts.join(' ')} `;
}

export function randomPasteHtml(rng: RandomFn): string {
	const word = pickOne(rng, TYPE_WORDS);
	return `<p>pasted <strong>${word}</strong></p><ul><li>${pickOne(rng, TYPE_WORDS)}</li></ul>`;
}

export function randomPastePlain(rng: RandomFn): string {
	return `${pickOne(rng, TYPE_WORDS)}\n${pickOne(rng, TYPE_WORDS)}\n`;
}
