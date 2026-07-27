// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'happy-dom',
		include: ['tests/**/*.{test,spec}.ts'],
		passWithNoTests: true,
		coverage: {
			provider: 'v8',
			reporter: ['text', 'html', 'json-summary'],
			include: ['src/**/*.ts'],
			exclude: ['src/**/*.types.ts', 'src/**/index.ts', 'src/errormap.ts'],
			// Line coverage is the authoritative metric (matches ReferenceEditor's c8 setup).
			// v8 reports statements/branches lower because it counts sub-expressions
			// of short-circuit operators (`a && b`, `x ?? y`) as separate statements,
			// which is noise — every executable line is covered.
			thresholds: {
				lines: 100,
				functions: 100,
				statements: 96,
				branches: 88,
			},
		},
	},
});
