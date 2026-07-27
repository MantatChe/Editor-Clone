// SPDX-License-Identifier: MIT
/**
 * Custom ESLint rule enforcing the cross-package import graph from
 * docs/architecture/Editor-Clone-Architecture.md §2.3, configured via
 * tools/dependency-rules.json.
 *
 * Rules:
 *   1. A package may only import from other @editor-clone/* packages listed
 *      in its explicit `allow` array. Packages without an `allow` entry
 *      are rejected (no implicit fallback) — add them to
 *      tools/dependency-rules.json when introducing a new package.
 *   2. Feature packages must NEVER import from framework adapter packages
 *      (react/vue/angular/svelte).
 *   3. No package may import from @reference-editor/* (defensive layer — also
 *      caught by the license gate, but caught at lint-time too).
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const RULES_FILE = path.resolve(__dirname, '..', 'dependency-rules.json');

// Loaded once per ESLint process; the rules file is small and stable across a lint run.
const RULES = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));

// Cache: directory path → owning package name (or null). Avoids walking the
// tree once per linted file in large codebases.
const PKG_NAME_CACHE = new Map();

function findOwnPackageName(filename) {
	let dir = path.dirname(filename);
	const visited = [];
	while (dir !== path.dirname(dir)) {
		const cached = PKG_NAME_CACHE.get(dir);
		if (cached !== undefined) {
			for (const v of visited) PKG_NAME_CACHE.set(v, cached);
			return cached;
		}
		visited.push(dir);
		const pkgJson = path.join(dir, 'package.json');
		if (fs.existsSync(pkgJson)) {
			const { name = null } = JSON.parse(fs.readFileSync(pkgJson, 'utf8'));
			for (const v of visited) PKG_NAME_CACHE.set(v, name);
			return name;
		}
		dir = path.dirname(dir);
	}
	for (const v of visited) PKG_NAME_CACHE.set(v, null);
	return null;
}

function isEditorCloneImport(source) {
	return source.startsWith('@editor-clone/');
}

function isReferenceEditorImport(source) {
	return source.startsWith('@reference-editor/') || source === 'reference-editor' || source.startsWith('reference-editor/');
}

module.exports = {
	meta: {
		type: 'problem',
		docs: {
			description: 'Enforce cross-package import graph from architecture §2.3',
			recommended: true,
		},
		messages: {
			banned: 'Banned import: "{{src}}" is not allowed in {{own}} (per architecture §2.3 + tools/dependency-rules.json).',
			unlisted:
				'Package {{own}} has no explicit `allow` entry in tools/dependency-rules.json. Add it before importing @editor-clone/* siblings.',
			reference-editor:
				'Banned import: "{{src}}" is from @reference-editor/* which is Class C per LICENSE-POLICY.md. Never import.',
		},
		schema: [],
	},
	create(context) {
		const filename =
			typeof context.getFilename === 'function'
				? context.getFilename()
				: context.filename || context.physicalFilename || '';
		const own = findOwnPackageName(filename);
		const isTestFile =
			/[\\/]tests?[\\/]/.test(filename) ||
			/\.test\.[cm]?[jt]s$/.test(filename) ||
			/[\\/]_helpers\.[cm]?[jt]s$/.test(filename);

		function check(node, source) {
			if (isReferenceEditorImport(source)) {
				context.report({ node, messageId: 'reference-editor', data: { src: source } });
				return;
			}
			if (!isEditorCloneImport(source) || !own) return;
			// Test files may import any @editor-clone sibling to assemble a real editor.
			if (isTestFile) return;
			const allowed = RULES.allow[own];
			if (!allowed) {
				context.report({ node, messageId: 'unlisted', data: { own } });
				return;
			}
			if (!allowed.includes(source) && !allowed.some(a => source.startsWith(a + '/'))) {
				context.report({ node, messageId: 'banned', data: { src: source, own } });
			}
		}

		return {
			ImportDeclaration(node) {
				check(node, node.source.value);
			},
			ImportExpression(node) {
				if (node.source.type === 'Literal') check(node, node.source.value);
			},
		};
	},
};
