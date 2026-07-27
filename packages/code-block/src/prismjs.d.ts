// SPDX-License-Identifier: MIT

declare module 'prismjs' {
	const Prism: {
		readonly languages: Record<string, unknown>;
		tokenize(text: string, grammar: unknown): unknown[];
	};
	export default Prism;
}

declare module 'prismjs/components/prism-*.js';
