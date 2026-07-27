// SPDX-License-Identifier: MIT
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const noInternalImports = require('./tools/eslint-rules/no-internal-imports.cjs');

const editorClonePlugin = {
	rules: {
		'no-internal-imports': noInternalImports,
	},
};

export default [
	{
		ignores: [
			'**/node_modules/**',
			'**/dist/**',
			'**/.turbo/**',
			'**/.tmp/**',
			'**/coverage/**',
			'**/output/**',
			'**/reports/**',
			'**/etc/**',
			'**/tsup.config.bundled_*.mjs',
		],
	},
	{
		files: ['**/*.ts', '**/*.tsx'],
		languageOptions: {
			parser: tsParser,
			parserOptions: {
				ecmaVersion: 'latest',
				sourceType: 'module',
				project: false,
			},
		},
		plugins: {
			'@typescript-eslint': tsPlugin,
			'@editor-clone': editorClonePlugin,
		},
		rules: {
			'@editor-clone/no-internal-imports': 'error',
			'@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
			'@typescript-eslint/no-explicit-any': 'warn',
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: ['@reference-editor/*', 'reference-editor', 'reference-editor/*'],
							message: 'Class C per LICENSE-POLICY.md §2; never import.',
						},
						{
							group: [
								'prosemirror-*',
								'lexical',
								'@lexical/*',
								'slate',
								'@tiptap/*',
								'quill',
								'yjs',
								'y-protocols',
							],
							message:
								'Not on the whitelist per LICENSE-POLICY.md §4.7; project doctrine is to build the engine from scratch.',
						},
					],
				},
			],
			eqeqeq: ['error', 'always', { null: 'ignore' }],
			'no-var': 'error',
			'prefer-const': 'error',
		},
	},
	{
		files: ['**/*.mjs', '**/*.cjs', '**/*.js'],
		languageOptions: {
			ecmaVersion: 'latest',
			sourceType: 'module',
		},
		rules: {
			'no-var': 'error',
			'prefer-const': 'error',
		},
	},
];
