#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Clean-room-safe issue-corpus classifier: consumes already downloaded public
// GitHub issue metadata and emits titles/labels/URLs only, not source code.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const input = process.argv[2] ?? process.env.EDITOR_ISSUE_CORPUS_INPUT;
if (!input) {
	console.error('Usage: node tools/scripts/classify-editor-issue-corpus.mjs <all_issues.csv|all_issues.jsonl>');
	process.exit(1);
}
const outDir = resolve(root, 'reports/editor-issue-corpus');
mkdirSync(outDir, { recursive: true });

const bugLike = /(^|[:\s])bug|type:\s*bug|type:bug|bug:functionality|regression/i;
const excludedResolution =
	/duplicate|invalid|wont\s*fix|wontfix|works for me|expired|stale|question|support|feature|improvement|docs/i;
const browserNoise = /browser:\s*(?:ie|opera)|\bie\s*11\b|internet explorer|\bopera(?:\s+(?:browser|mini))?\b/i;

const categories = [
	[
		'selection-caret',
		'Selection/光标',
		/selection|cursor|caret|range|focus|arrow|keyboard|native selection|dom selection/i,
	],
	['image-media', 'Image/media', /image|img|figure|caption|resize|upload|media|embed/i],
	['table', 'Table', /table|cell|thead|tbody|nested table|\btr\b|\btd\b/i],
	['link', 'Link', /link|href|url|anchor/i],
	['paste-clipboard', 'Paste/剪贴板', /paste|clipboard|copy|cut|drag|drop|office|word|gdocs|google docs/i],
	['ime-cjk', 'IME/中文输入', /ime|composition|chinese|cjk|japanese|korean|input method|中文|拼音/i],
	['font-style', 'Font/样式', /font|style|format|bold|italic|underline|color|highlight|superscript|subscript/i],
	['list', 'List', /list|todo|checklist|bulleted|numbered|indent|outdent/i],
	['firefox', 'Firefox', /firefox|browser:\s*firefox|browser:firefox/i],
	['safari', 'Safari/WebKit', /safari|webkit|browser:\s*safari|browser:safari/i],
	['mobile-touch', 'Mobile/touch', /mobile|touch|android|ios|iphone|ipad/i],
	['undo-redo', 'Undo/Redo', /undo|redo|history/i],
	['heading', 'Heading/title', /heading|title|h1|h2|h3/i],
	[
		'collaboration',
		'Collaboration',
		/collab|collaboration|track changes|track-changes|suggestion|real[-\s]?time|realtime|operational transform|\bot\b|crdt/i,
	],
];

const coverage = {
	'selection-caret': [
		'apps/e2e/tests/selection-regression.spec.ts',
		'tests/regression/selection-grace-inline.property.test.ts',
	],
	'image-media': ['packages/image/tests/image.test.ts', 'apps/e2e/tests/image-paste-resize-property.spec.ts'],
	table: ['packages/table/tests/table.test.ts', 'packages/table/tests/table.monkey.test.ts'],
	link: ['packages/link/tests/link.test.ts'],
	'paste-clipboard': [
		'packages/clipboard/tests/htmlpaste.test.ts',
		'packages/paste-from-office/tests/pastefromoffice.test.ts',
	],
	'ime-cjk': ['apps/e2e/tests/ime-cjk-input.spec.ts', 'packages/basic-styles/tests/ime-integration.test.ts'],
	'font-style': ['packages/font/tests/font.test.ts', 'packages/basic-styles/tests'],
	list: ['packages/list/tests/list.test.ts', 'tests/regression/list-ul-dom-selection.test.ts'],
	firefox: ['apps/e2e/playwright.config.ts CROSS_BROWSER=1'],
	safari: ['apps/e2e/tests/mobile-touch-safari.spec.ts', 'npm script test:mobile-safari'],
	'mobile-touch': ['apps/e2e/tests/mobile-touch-safari.spec.ts'],
	'undo-redo': ['packages/undo/tests/undo.test.ts', 'apps/e2e/tests/virtual-user-strict-undo.spec.ts'],
	heading: ['packages/heading/tests/heading.test.ts'],
	collaboration: [
		'packages/collaboration-core/tests',
		'packages/real-time-collaboration/tests/realtimecollaboration.test.ts',
	],
};

const stats = {
	input,
	generatedAt: new Date().toISOString(),
	totalIssues: 0,
	bugLike: 0,
	closedBugLike: 0,
	usefulFixedBugs: 0,
	excludedBugLike: 0,
	byRepo: {},
	categories: {},
};
for (const [key, name] of categories) {
	stats.categories[key] = { name, count: 0, coverage: coverage[key] ?? [] };
}

const rows = [];

function parseCsv(text) {
	const rows = [];
	let row = [];
	let field = '';
	let inQuotes = false;
	let i = 0;
	if (text.charCodeAt(0) === 0xfeff) i = 1;
	for (; i < text.length; i += 1) {
		const ch = text[i];
		if (inQuotes) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i += 1;
				} else {
					inQuotes = false;
				}
			} else {
				field += ch;
			}
			continue;
		}
		if (ch === '"') {
			inQuotes = true;
		} else if (ch === ',') {
			row.push(field);
			field = '';
		} else if (ch === '\n') {
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else if (ch === '\r') {
			if (text[i + 1] === '\n') i += 1;
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else {
			field += ch;
		}
	}
	if (field.length > 0 || row.length > 0) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}

function readIssueCsv(file) {
	const parsed = parseCsv(readFileSync(file, 'utf8'));
	const header = parsed.shift();
	if (!header?.length) throw new Error(`CSV header not found in ${file}`);
	return parsed
		.filter(row => row.some(cell => cell !== ''))
		.map(row => Object.fromEntries(header.map((key, index) => [key, row[index] ?? ''])));
}

function readIssueJsonlText(text) {
	return text
		.split(/\r?\n/u)
		.filter(line => line.trim() !== '')
		.map(line => JSON.parse(line));
}

function readIssues(file) {
	const text = readFileSync(file, 'utf8');
	const firstNonWhitespace = text.trimStart()[0];
	if (file.endsWith('.jsonl') || firstNonWhitespace === '{') return readIssueJsonlText(text);
	return readIssueCsv(file);
}

for (const issue of readIssues(input)) {
	stats.totalIssues += 1;
	const labels = String(issue.labels ?? '');
	const title = String(issue.title ?? '');
	const body = String(issue.body ?? '');
	const blob = `${title}\n${labels}\n${body}`;
	const isBug = bugLike.test(labels) || bugLike.test(title);
	if (!isBug) continue;
	stats.bugLike += 1;
	if (issue.state !== 'closed') continue;
	stats.closedBugLike += 1;
	if (excludedResolution.test(labels) || browserNoise.test(`${labels}\n${title}`)) {
		stats.excludedBugLike += 1;
		continue;
	}
	stats.usefulFixedBugs += 1;
	stats.byRepo[issue.repo] = (stats.byRepo[issue.repo] ?? 0) + 1;
	const matched = [];
	for (const [key, name, pattern] of categories) {
		if (pattern.test(blob)) {
			matched.push(key);
			stats.categories[key].count += 1;
		}
	}
	rows.push({
		repo: issue.repo,
		number: issue.number,
		state: issue.state,
		created_at: issue.created_at,
		closed_at: issue.closed_at,
		labels,
		categories: matched.join(';'),
		title,
		url: issue.html_url,
	});
}

function csvCell(value) {
	const text = String(value ?? '');
	return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const csvHeader = ['repo', 'number', 'state', 'created_at', 'closed_at', 'labels', 'categories', 'title', 'url'];
const csv =
	[csvHeader.join(','), ...rows.map(row => csvHeader.map(key => csvCell(row[key])).join(','))].join('\n') + '\n';
writeFileSync(resolve(outDir, 'useful-fixed-bugs.csv'), csv);
writeFileSync(resolve(outDir, 'useful-fixed-bugs.summary.json'), JSON.stringify(stats, null, 2));

const categoryRows = Object.entries(stats.categories).sort((a, b) => b[1].count - a[1].count);
const markdown = [
	'# Editor issue corpus triage — useful fixed bugs',
	'',
	`Generated: ${stats.generatedAt}`,
	`Input: \`${input}\``,
	'',
	'## Filter',
	'',
	'- Include: public GitHub `type:issue` records already downloaded locally.',
	'- Include: closed issues with bug/regression labels or bug/regression title signal.',
	'- Exclude: duplicate, invalid, wontfix, works-for-me, expired, stale, question, support, feature, improvement, docs, and obsolete IE/Opera browser-only labels/titles.',
	'- Output intentionally stores metadata/title/labels/URL only; no upstream source code is inspected.',
	'',
	'## Counts',
	'',
	`- Total issues in corpus: **${stats.totalIssues}**`,
	`- Bug-like issues: **${stats.bugLike}**`,
	`- Closed bug-like issues: **${stats.closedBugLike}**`,
	`- Useful fixed bugs after exclusions: **${stats.usefulFixedBugs}**`,
	'',
	'## Useful fixed bugs by repo',
	'',
	...Object.entries(stats.byRepo)
		.sort((a, b) => b[1] - a[1])
		.map(([repo, count]) => `- \`${repo}\`: **${count}**`),
	'',
	'## Category density and local coverage hooks',
	'',
	'Categories overlap when one issue touches multiple risk areas.',
	'',
	'| Category | Matching useful bugs | Local coverage hooks |',
	'|---|---:|---|',
	...categoryRows.map(
		([key, info]) => `| ${info.name} | ${info.count} | ${info.coverage.map(x => `\`${x}\``).join('<br>')} |`,
	),
	'',
	'## Files',
	'',
	`- \`${resolve(outDir, 'useful-fixed-bugs.csv')}\``,
	`- \`${resolve(outDir, 'useful-fixed-bugs.summary.json')}\``,
	'',
];
writeFileSync(resolve(outDir, 'README.md'), markdown.join('\n'));

console.log(
	JSON.stringify(
		{
			outDir,
			usefulFixedBugs: stats.usefulFixedBugs,
			byRepo: stats.byRepo,
			categoryRows: categoryRows.map(([key, info]) => [key, info.count]),
		},
		null,
		2,
	),
);
