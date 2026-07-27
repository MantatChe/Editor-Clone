#!/usr/bin/env node
// SPDX-License-Identifier: MIT
//
// Feature-coverage audit for the Editor Clone monorepo.
//
// Compliance note (LICENSE-POLICY §6 + README hard rule 3):
//   This script DOES NOT read reference rich-text editor source.
//   The expected-feature checklist below is composed from public, marketing-
//   level feature names that the project's own roadmap (README + PROMPT-MANUAL)
//   already references. The output is an internal backlog input only and MUST
//   NOT be moved into `specs/`, where it could feed clean-room implementers.
//
// Usage:  node tools/scripts/audit-feature-coverage.mjs
// Output: docs/audit/spec-vs-implementation.md
//         docs/audit/spec-vs-implementation.json (raw data)

import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PKG_DIR = join(ROOT, 'packages');
const OUT_DIR = join(ROOT, 'docs', 'audit');
const OUT_MD = join(OUT_DIR, 'spec-vs-implementation.md');
const OUT_JSON = join(OUT_DIR, 'spec-vs-implementation.json');

// ---------------------------------------------------------------------------
// Filesystem helpers
// ---------------------------------------------------------------------------

function walk(dir, out = []) {
	if (!existsSync(dir)) return out;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name);
		if (entry.isDirectory()) walk(p, out);
		else out.push(p);
	}
	return out;
}

function readMaybe(path) {
	try {
		return readFileSync(path, 'utf8');
	} catch {
		return '';
	}
}

// ---------------------------------------------------------------------------
// Per-package metrics (purely internal evidence)
// ---------------------------------------------------------------------------

function measurePackage(pkg) {
	const src = join(PKG_DIR, pkg, 'src');
	const tests = join(PKG_DIR, pkg, 'tests');
	const etc = join(PKG_DIR, pkg, 'etc');

	const srcFiles = walk(src).filter(f => f.endsWith('.ts'));
	const testFiles = walk(tests).filter(f => /\.tsx?$/.test(f));
	const apiReports = walk(etc).filter(f => f.endsWith('.api.md'));

	let srcLoc = 0;
	let testLoc = 0;
	let exports = 0;
	let testCases = 0;
	let todos = 0;
	let notImpl = 0;
	let throwsNotImpl = 0;

	for (const f of srcFiles) {
		const c = readMaybe(f);
		srcLoc += c.split('\n').length;
		const exp = c.match(/^export\s+(class|function|const|let|interface|type|enum|default\s+\w+|\{)/gm);
		if (exp) exports += exp.length;
		if (/\b(TODO|FIXME|XXX|HACK)\b/.test(c)) todos++;
		if (/NotYetImplementedError/.test(c)) notImpl++;
		if (/throw new Error\(['"`]Not (yet )?implement/i.test(c)) throwsNotImpl++;
	}
	for (const f of testFiles) {
		const c = readMaybe(f);
		testLoc += c.split('\n').length;
		const m = c.match(/^\s*(test|it)\s*\(/gm);
		if (m) testCases += m.length;
	}

	const apiSurface = apiReports.reduce((n, f) => {
		const c = readMaybe(f);
		const m = c.match(/^export\s+/gm);
		return n + (m ? m.length : 0);
	}, 0);

	return {
		exists: srcFiles.length > 0,
		srcFiles: srcFiles.length,
		srcLoc,
		testFiles: testFiles.length,
		testLoc,
		testCases,
		exports,
		apiSurface,
		todos,
		notImpl,
		throwsNotImpl,
		testToSrcLoc: srcLoc > 0 ? +(testLoc / srcLoc).toFixed(2) : 0,
	};
}

// ---------------------------------------------------------------------------
// Feature-area checklist (PUBLIC FEATURE NAMES ONLY — no upstream source)
// Each row: [package-name | null, sub-feature labels expected at depth]
// Sub-features come from this project's own README roadmap + commonly-known
// editor feature names. They are aspirational targets, not specs.
// ---------------------------------------------------------------------------

const CATEGORIES = [
	{
		id: 'core',
		title: 'Core engine & runtime (P0)',
		entries: [
			[
				'engine',
				[
					'Model tree',
					'View tree',
					'DataController',
					'EditingController',
					'DomConverter',
					'Conversion (up/downcast)',
					'Schema',
					'Differ',
					'OT transform matrix',
					'LiveRange/Marker',
					'History/Undo basis',
				],
			],
			['core', ['Editor base', 'Plugin protocol', 'Command base', 'Keystrokes', 'Config']],
			['utils', ['Emitter/Observable', 'Errors', 'Diff', 'Locale/i18n']],
			['ui', ['View base', 'Toolbar', 'Dropdown', 'Button', 'Balloon panel', 'Dialog', 'Focus tracker']],
			['widget', ['Widget mark', 'Widget toolbar', 'TypeAround', 'Selection over widget']],
			['enter', ['Enter command', 'Shift+Enter']],
			['typing', ['Insert text', 'Delete (char/word)', 'IME composition', 'Input observer integration']],
			['undo', ['Undo command', 'Redo command', 'Batch grouping']],
			['paragraph', ['Paragraph element', 'Schema entry', 'Conversion']],
		],
	},
	{
		id: 'editors',
		title: 'Editor types',
		entries: [
			['classic-editor', ['Toolbar above', 'Editable area']],
			['headless-editor', ['No DOM mount', 'API-only ops']],
			['static-renderer', ['HTML render w/o editing']],
			[null, ['InlineEditor', 'BalloonEditor', 'DecoupledEditor', 'MultiRootEditor']],
		],
	},
	{
		id: 'text-formatting',
		title: 'Text formatting (P1)',
		entries: [
			['basic-styles', ['Bold', 'Italic', 'Underline', 'Strikethrough', 'Code', 'Subscript', 'Superscript']],
			['font', ['Font family', 'Font size', 'Font color', 'Font background color']],
			['color', ['Picker palette', 'Recently used']],
			['highlight', ['Marker', 'Pen colors']],
			['remove-format', ['Strip inline format']],
		],
	},
	{
		id: 'block-formatting',
		title: 'Block formatting (P2)',
		entries: [
			['heading', ['H1-H6', 'Configurable levels']],
			['block-quote', ['Toggle blockquote']],
			['horizontal-line', ['Insert hr']],
			['code-block', ['Toggle code block', 'Language picker', 'Syntax highlight (P19)']],
			['alignment', ['Left/Center/Right/Justify']],
			['indent', ['Block indent/outdent', 'List indent']],
			['line-height', ['Per-block line height']],
			['style', ['Named block/inline styles']],
		],
	},
	{
		id: 'lists',
		title: 'Lists (P3)',
		entries: [
			['list', ['Bulleted', 'Numbered', 'Nested', 'Multi-block items']],
			['list-properties', ['Bullet style', 'Numbered start', 'Reversed']],
			['multi-level-list', ['Legal numbering', 'Roman/letter levels']],
			['todo-list', ['Checkbox items', 'Toggle done']],
		],
	},
	{
		id: 'links',
		title: 'Links & bookmarks (P4)',
		entries: [
			['link', ['Link command', 'Edit/unlink', 'AutoLink', 'Decorators (target/rel)']],
			['bookmark', ['Insert anchor', 'Edit/remove']],
		],
	},
	{
		id: 'tables',
		title: 'Tables (P5)',
		entries: [
			[
				'table',
				[
					'Insert table',
					'Add/remove row/col',
					'Cell selection (multi-cell)',
					'Merge/split cells',
					'Table toolbar',
					'Cell properties (border/bg/align)',
					'Table properties (alignment/width/border)',
					'Column resize',
					'Caption',
					'Layout vs semantic tables',
					'Paste from Office tables',
				],
			],
		],
	},
	{
		id: 'images',
		title: 'Images (P6)',
		entries: [
			['image', ['Block image', 'Inline image', 'Insert via URL', 'Alt text', 'Link image']],
			['image-caption', ['Toggle caption', 'Editable caption']],
			['image-resize', ['Handle resize', 'Style presets (50/75/100%)']],
			['image-style', ['Align styles', 'Side image']],
			[null, ['ImageUpload integration', 'PictureEditing (srcset)', 'ImageOptimizer']],
		],
	},
	{
		id: 'clipboard',
		title: 'Clipboard hardening (P7)',
		entries: [
			['clipboard', ['Cut/Copy/Paste pipeline', 'Plain text fallback']],
			['paste-from-office', ['Word docs normalization', 'Google Docs normalization', 'Excel tables']],
			[null, ['Paste from Markdown', 'Drag & drop blocks', 'Drag handle in toolbar']],
		],
	},
	{
		id: 'html-io',
		title: 'HTML / Markdown I/O (P8)',
		entries: [
			[
				'general-html-support',
				['Allow attributes', 'Allow styles', 'Allow classes', 'Disallow rules', 'Schema extension'],
			],
			['html-embed', ['Raw HTML widget', 'Preview render']],
			['html-comment', ['Preserve comments through round trip']],
			['source-editing', ['Toggle raw HTML view', 'Round-trip safety']],
			['full-page-html', ['<html>/<head> round trip', 'Doctype preserve']],
			['markdown-gfm', ['Markdown in', 'Markdown out', 'GFM tables/strike/task']],
		],
	},
	{
		id: 'productivity',
		title: 'Productivity (P9)',
		entries: [
			['find-and-replace', ['Find', 'Replace', 'Replace all', 'Regex/Match case']],
			['show-blocks', ['Block outline overlay']],
			['autoformat', ['Markdown shortcuts (** _ # > etc.)']],
			['special-characters', ['Insert character', 'Grouped categories']],
			['emoji', ['Picker', 'Skin tone', ':keyword:']],
			['auto-text-transform', ['Smart quotes', 'En/em dash', '(c) etc.']],
			['mention', ['@/# trigger', 'Async data feed']],
			['command-palette', ['Cmd+K palette', 'Fuzzy search', 'Slash variant']],
			[null, ['Case change', 'Format painter', 'Merge fields', 'Templates', 'Fullscreen']],
		],
	},
	{
		id: 'page-mgmt',
		title: 'Page management (P10)',
		entries: [
			['document-outline', ['Headings panel', 'Jump-to-heading']],
			['table-of-contents', ['Insert ToC', 'Auto refresh']],
			['footnote', ['Insert footnote', 'Renumber']],
			['page-break', ['Insert page break', 'Render in pagination']],
			['pagination', ['Visual page boundaries', 'Page count']],
			['content-minimap', ['Scroll minimap']],
		],
	},
	{
		id: 'media',
		title: 'Media embeds (P11)',
		entries: [
			['media-embed', ['Insert by URL', 'Provider whitelist', 'Preview render']],
			['media-embed-resize', ['Resize handles']],
			['rich-embed-card', ['Card layout', 'OpenGraph parse']],
		],
	},
	{
		id: 'other',
		title: 'Other features (P12)',
		entries: [
			['text-part-language', ['lang attribute', 'BCP-47 picker']],
			['word-count', ['Words', 'Characters', 'Update event']],
			['document-title', ['Editable title', 'Schema separate from body']],
			['email-helper', ['Mailto recipe', 'Sanitize for email']],
		],
	},
	{
		id: 'collab',
		title: 'Collaboration (P13/P14)',
		entries: [
			['collaboration-core', ['Awareness protocol', 'Client transport', 'Snapshot replay', 'Async envelope']],
			['real-time-collaboration', ['Co-author cursors', 'Selection broadcast', 'OT integration with engine']],
			['comments', ['Inline comments', 'Comment thread UI', 'Resolve/reopen']],
			['track-changes', ['Suggest insertion', 'Suggest deletion', 'Accept/reject', 'Conflict resolve']],
			['revision-history', ['Snapshot revisions', 'Diff view', 'Restore']],
			['cloud-services-client', ['Token broker', 'Channel multiplexing']],
		],
	},
	{
		id: 'upload',
		title: 'Upload & assets (P15)',
		entries: [
			['upload-adapter-base64', ['Base64 inline']],
			['upload-adapter-simple', ['Multipart upload', 'Progress events']],
			['upload-adapter-uploadcare-like', ['Provider picker', 'Crop/edit']],
			['asset-manager', ['Browse uploaded', 'Re-insert', 'Search']],
		],
	},
	{
		id: 'import-export',
		title: 'Import / Export (P16)',
		entries: [
			[
				'export-pdf',
				['HTML → PDF', 'Page size/margins', 'Headers/footers', 'Tables', 'Lists', 'Images', 'CJK fonts'],
			],
			['export-word', ['HTML → DOCX', 'Tables', 'Lists', 'Images', 'Comments/Track Changes']],
			['import-word', ['DOCX → HTML', 'Tables', 'Lists', 'Inline styles', 'Comments preserve']],
		],
	},
	{
		id: 'ai',
		title: 'AI assistance (P17)',
		entries: [
			['ai-core', ['Provider abstraction', 'Streaming', 'Rate limit', 'Auth']],
			['ai-quick-actions', ['Improve writing', 'Shorten', 'Lengthen', 'Custom prompt']],
			['ai-chat', ['Sidebar chat UI', 'Apply to editor', 'Shortcut']],
			['ai-review', ['Comment-style suggestions', 'Apply fix']],
			['ai-translate', ['Pick language', 'Preview before apply']],
		],
	},
	{
		id: 'ergonomics',
		title: 'Advanced editing ergonomics (P18)',
		entries: [
			['hard-break', ['Shift+Enter line break']],
			['gap-cursor', ['Cursor between blocks/widgets']],
			['placeholder', ['Empty editor placeholder']],
			['trailing-node', ['Auto-append paragraph at end']],
			['block-selection', ['Select whole block', 'Multi-block selection']],
			['details', ['Collapsible details/summary']],
			['admonition', ['Note/Warning/Tip blocks']],
			['invisible-characters', ['Show pilcrow/space/tab']],
			['drag-handle', ['Drag block by handle']],
		],
	},
	{
		id: 'technical',
		title: 'Technical writing (P19)',
		entries: [
			['code-block', ['Syntax highlight', 'Language picker']],
			['math', ['Inline math', 'Block math', 'LaTeX/KaTeX render']],
			['diagram', ['Mermaid/PlantUML insert', 'Render preview']],
		],
	},
	{
		id: 'contextual-ui',
		title: 'Contextual UI (P20)',
		entries: [
			['floating-toolbar', ['Show on selection', 'Position vs viewport']],
			['contextual-toolbar', ['Per-widget toolbar']],
			['block-toolbar', ['Per-block menu (left gutter)']],
			['command-palette', ['(see Productivity)']],
		],
	},
	{
		id: 'a11y',
		title: 'Accessibility (P20)',
		entries: [
			[
				'accessibility',
				['ARIA labels', 'Keyboard shortcut help dialog', 'High-contrast', 'Screen reader announcements'],
			],
			[null, ['ATAG/WCAG conformance audit']],
		],
	},
	{
		id: 'adapters',
		title: 'Headless / host adapters (P21)',
		entries: [
			['headless-editor', ['(see Editors)']],
			['static-renderer', ['(see Editors)']],
			['json-data', ['Model ↔ JSON', 'JSON ↔ HTML']],
			['react', ['<Editor /> component', 'Refs', 'Props sync']],
			['vue', ['<Editor /> component', 'v-model']],
			[null, ['Angular adapter', 'Svelte adapter']],
		],
	},
	{
		id: 'qa',
		title: 'QA / Diagnostics (P22)',
		entries: [['diagnostics', ['Runtime probes', 'Error reporting hooks']]],
	},
	{
		id: 'builder',
		title: 'Editor builder (P23)',
		entries: [
			['builder-manifest', ['Feature registry', 'Default presets']],
			['builder-resolver', ['Dependency resolution', 'Conflict detection']],
			['builder-analysis', ['Bundle size estimate', 'Dependency graph']],
			['builder-export', ['Code generation', 'Config JSON export']],
			['builder-preview', ['Sandbox iframe', 'Sample documents']],
			['builder-ui', ['Feature picker', 'Search', 'Share state in URL']],
		],
	},
];

// ---------------------------------------------------------------------------
// Tier classification (internal evidence only)
// ---------------------------------------------------------------------------

function classify(pkg, m) {
	if (!m || !m.exists) return { tier: '⬜', reason: 'package missing' };

	const flags = [];
	if (m.notImpl > 0) flags.push(`${m.notImpl} NotYetImplementedError site${m.notImpl > 1 ? 's' : ''}`);
	if (m.throwsNotImpl > 0) flags.push(`${m.throwsNotImpl} "Not implemented" throw${m.throwsNotImpl > 1 ? 's' : ''}`);
	if (m.todos > 0) flags.push(`${m.todos} TODO/FIXME file${m.todos > 1 ? 's' : ''}`);

	// Density rules v2 — purely intra-repo. Tier names follow `docs/decisions/D-003-…`.
	//
	//   🟥 thin: <300 src LOC OR test cases <10 OR test:src LOC ratio <0.3 — UNLESS the
	//          package is logic-dense (see 🟦 below).
	//   🟦 needs-human-review: srcLoc >= 1000 AND testToSrcLoc < 0.3 AND testCases >= 10.
	//          These packages are usually "lots of pure logic, concise tests" and the
	//          density rule penalizes them unfairly (see `docs/audit/per-package/table.md`
	//          and `docs/audit/per-package/typing.md` for the case studies that motivated
	//          this carve-out). Reviewer must inspect file-by-file before assigning a
	//          permanent 🟥/🟧/🟩 tier.
	//   🟩 dense: test cases >=100 AND test:src ratio >=0.5 AND no notImpl/throwsNotImpl
	//   🟧 otherwise (partial)
	//
	// Hard demote: any notImpl/throwsNotImpl in source blocks dense status.
	let tier = '🟧';
	const thin = m.srcLoc < 300 || m.testCases < 10 || m.testToSrcLoc < 0.3;
	const logicDense = m.srcLoc >= 1000 && m.testToSrcLoc < 0.3 && m.testCases >= 10;
	const dense = m.testCases >= 100 && m.testToSrcLoc >= 0.5 && m.notImpl === 0 && m.throwsNotImpl === 0;

	if (thin && !logicDense) tier = '🟥';
	if (logicDense) tier = '🟦';
	if (dense) tier = '🟩';
	if ((m.notImpl > 0 || m.throwsNotImpl > 0) && tier === '🟩') tier = '🟧';

	if (tier === '🟦') {
		flags.push('logic-dense; needs file-by-file review (see docs/audit/per-package/)');
	}

	return { tier, reason: flags.join('; ') };
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

const allPkgs = readdirSync(PKG_DIR).filter(n => {
	try {
		return statSync(join(PKG_DIR, n)).isDirectory();
	} catch {
		return false;
	}
});
const measurements = Object.fromEntries(allPkgs.map(p => [p, measurePackage(p)]));

const seen = new Set();
const rows = [];
for (const cat of CATEGORIES) {
	for (const [pkg] of cat.entries) {
		if (pkg) seen.add(pkg);
	}
}
const uncategorized = allPkgs.filter(p => !seen.has(p)).sort();

// ---------------------------------------------------------------------------
// Render Markdown
// ---------------------------------------------------------------------------

const lines = [];
const now = new Date().toISOString().slice(0, 10);

lines.push('<!-- SPDX-License-Identifier: MIT -->');
lines.push('');
lines.push('# Spec vs Implementation Audit');
lines.push('');
lines.push(`_Generated: ${now} — by \`tools/scripts/audit-feature-coverage.mjs\`_`);
lines.push('');
lines.push('## Compliance');
lines.push('');
lines.push('This audit was produced **without reading any reference rich-text editor source**. The');
lines.push('expected-feature checklist below is composed of public, marketing-level');
lines.push("feature names that already appear in this repo's own README roadmap and");
lines.push('PROMPT-MANUAL. The document is an **internal backlog input**; it MUST NOT');
lines.push('be promoted into `specs/`, because that would feed clean-room implementers');
lines.push('a derivative reference. See `docs/legal/LICENSE-POLICY.md` §6 and README');
lines.push('hard rule #3.');
lines.push('');
lines.push('## Tier legend');
lines.push('');
lines.push('Tiers use **intra-repo evidence only** (LOC, test cases, test:src ratio,');
lines.push('`NotYetImplementedError` / TODO density). Sub-feature checkmarks (if any)');
lines.push('are subjective reviewer notes, not test-derived.');
lines.push('');
lines.push('| Tier | Meaning |');
lines.push('|------|---------|');
lines.push('| 🟩 | Dense — ≥100 tests AND test:src LOC ≥ 0.5 AND no not-implemented flags |');
lines.push('| 🟧 | Partial — exists with reasonable surface, but test density or completeness gaps |');
lines.push(
	'| 🟦 | **Logic-dense, needs human review** — ≥1000 src LOC, ≥10 tests, but test:src < 0.3. Likely a "lots of pure logic, concise tests" package the density rule penalizes unfairly. See `docs/audit/per-package/<pkg>.md` for verdict. |',
);
lines.push('| 🟥 | Thin — <300 src LOC OR <10 tests OR test:src LOC < 0.3, AND not flagged as logic-dense |');
lines.push('| ⬜ | Package does not exist in `packages/` |');
lines.push('');

// Headline numbers
const tot = allPkgs.reduce(
	(a, p) => {
		const m = measurements[p];
		a.files += m.srcFiles;
		a.loc += m.srcLoc;
		a.tests += m.testCases;
		a.testLoc += m.testLoc;
		a.notImpl += m.notImpl;
		a.throwsNotImpl += m.throwsNotImpl;
		a.todos += m.todos;
		return a;
	},
	{ files: 0, loc: 0, tests: 0, testLoc: 0, notImpl: 0, throwsNotImpl: 0, todos: 0 },
);
lines.push('## Headline');
lines.push('');
lines.push(`- Packages: **${allPkgs.length}**`);
lines.push(`- Source files: **${tot.files}** / Source LOC: **${tot.loc.toLocaleString()}**`);
lines.push(`- Test cases: **${tot.tests.toLocaleString()}** / Test LOC: **${tot.testLoc.toLocaleString()}**`);
lines.push(`- Repo-wide test:src LOC ratio: **${(tot.testLoc / tot.loc).toFixed(2)}**`);
lines.push(`- \`NotYetImplementedError\` sites: **${tot.notImpl}**`);
lines.push(`- \`throw new Error('Not implemented…')\` sites: **${tot.throwsNotImpl}**`);
lines.push(`- Files with TODO/FIXME/XXX/HACK: **${tot.todos}**`);
lines.push('');

// Per-category tables
for (const cat of CATEGORIES) {
	lines.push(`## ${cat.title}`);
	lines.push('');
	lines.push('| Tier | Package | src files | src LOC | exports | tests | test:src | flags | expected sub-features |');
	lines.push(
		'|------|---------|----------:|--------:|--------:|------:|---------:|-------|------------------------|',
	);
	for (const [pkg, subs] of cat.entries) {
		if (pkg === null) {
			lines.push(`| ⬜ | _(not packaged)_ | – | – | – | – | – | missing | ${subs.join(', ')} |`);
			continue;
		}
		const m = measurements[pkg];
		const { tier, reason } = classify(pkg, m);
		if (!m || !m.exists) {
			lines.push(`| ⬜ | \`${pkg}\` | – | – | – | – | – | not in repo | ${subs.join(', ')} |`);
			continue;
		}
		lines.push(
			`| ${tier} | \`${pkg}\` | ${m.srcFiles} | ${m.srcLoc.toLocaleString()} | ${m.exports} | ${m.testCases} | ${m.testToSrcLoc} | ${reason || '—'} | ${subs.join(', ')} |`,
		);
	}
	lines.push('');
}

if (uncategorized.length > 0) {
	lines.push('## Packages not yet placed in a category');
	lines.push('');
	lines.push('| Tier | Package | src files | src LOC | tests | test:src | flags |');
	lines.push('|------|---------|----------:|--------:|------:|---------:|-------|');
	for (const pkg of uncategorized) {
		const m = measurements[pkg];
		const { tier, reason } = classify(pkg, m);
		lines.push(
			`| ${tier} | \`${pkg}\` | ${m.srcFiles} | ${m.srcLoc.toLocaleString()} | ${m.testCases} | ${m.testToSrcLoc} | ${reason || '—'} |`,
		);
	}
	lines.push('');
}

// Top thin packages
const thinSorted = allPkgs
	.map(p => ({ p, m: measurements[p], t: classify(p, measurements[p]) }))
	.filter(x => x.t.tier === '🟥')
	.sort((a, b) => a.m.testCases - b.m.testCases || a.m.srcLoc - b.m.srcLoc);

// Logic-dense packages that need human review
const logicDenseSorted = allPkgs
	.map(p => ({ p, m: measurements[p], t: classify(p, measurements[p]) }))
	.filter(x => x.t.tier === '🟦')
	.sort((a, b) => b.m.srcLoc - a.m.srcLoc);

if (logicDenseSorted.length > 0) {
	lines.push('## Logic-dense packages flagged for human review (🟦)');
	lines.push('');
	lines.push('These pass `srcLoc ≥ 1000` and `testCases ≥ 10` but have `test:src < 0.3`.');
	lines.push('Density rule v1 mis-tagged them as 🟥 thin; the actual implementation is');
	lines.push('usually substantive. See per-package audits in `docs/audit/per-package/`.');
	lines.push('');
	lines.push('| Package | src LOC | tests | test:src | per-package audit |');
	lines.push('|---------|--------:|------:|---------:|-------------------|');
	for (const { p, m } of logicDenseSorted) {
		const audit = `docs/audit/per-package/${p}.md`;
		const auditCell = existsSync(join(ROOT, audit)) ? `[\`${audit}\`](../../${audit})` : '_not yet reviewed_';
		lines.push(`| \`${p}\` | ${m.srcLoc.toLocaleString()} | ${m.testCases} | ${m.testToSrcLoc} | ${auditCell} |`);
	}
	lines.push('');
}

lines.push('## Top "skeleton-only" candidates');
lines.push('');
lines.push('Packages tier-🟥 by intra-repo density rules, sorted by test count then LOC.');
lines.push('');
lines.push('| Package | src LOC | tests | test:src | flags |');
lines.push('|---------|--------:|------:|---------:|-------|');
for (const { p, m, t } of thinSorted.slice(0, 25)) {
	lines.push(`| \`${p}\` | ${m.srcLoc.toLocaleString()} | ${m.testCases} | ${m.testToSrcLoc} | ${t.reason || '—'} |`);
}
lines.push('');

// Top not-impl flag carriers
const notImplSorted = allPkgs
	.map(p => ({ p, m: measurements[p] }))
	.filter(x => x.m.notImpl + x.m.throwsNotImpl > 0)
	.sort((a, b) => b.m.notImpl + b.m.throwsNotImpl - (a.m.notImpl + a.m.throwsNotImpl));

if (notImplSorted.length > 0) {
	lines.push('## Packages with `NotYetImplementedError` or `Not implemented` throws');
	lines.push('');
	lines.push('| Package | NotYetImpl sites | "Not implemented" throws |');
	lines.push('|---------|----------------:|-------------------------:|');
	for (const { p, m } of notImplSorted) {
		lines.push(`| \`${p}\` | ${m.notImpl} | ${m.throwsNotImpl} |`);
	}
	lines.push('');
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_MD, await prettier.format(lines.join('\n'), { parser: 'markdown' }));
writeFileSync(
	OUT_JSON,
	await prettier.format(JSON.stringify({ generatedAt: now, totals: tot, measurements }), { parser: 'json' }),
);

console.log(`Wrote ${OUT_MD}`);
console.log(`Wrote ${OUT_JSON}`);
