#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Clean-room-safe ReferenceEditor release-note classifier. It consumes public release-note
// text already archived outside this repo and emits feature/fix metadata only.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const input = process.argv[2] ?? process.env.ReferenceEditor_RELEASE_NOTES_INPUT;
if (!input) {
	console.error('Usage: node tools/scripts/classify-reference-editor-release-notes.mjs <reference-editor_all_releases.json>');
	process.exit(1);
}

const outDir = resolve(root, 'reports/editor-issue-corpus');
mkdirSync(outDir, { recursive: true });

const featureBuckets = [
	[
		'collaboration',
		'Collaboration',
		/\bcollaboration\b|\bcollab\b|real[-\s]?time|presence|cloud services|synchroni[sz]ation|operations-compressor|conflict/i,
	],
	['comments', 'Comments', /\bcomments?\b|comment thread|annotation/i],
	['track-changes', 'Track changes', /track[-\s]?changes?|suggestions?|suggestion marker|accept suggestion|reject suggestion/i],
	['revision-history', 'Revision history', /revision[-\s]?history|revisions?|revision viewer|restore revision/i],
	['ai', 'AI', /\bai\b|ai chat|ai review|ai translate|quick actions|mcp tool|model/i],
	['pagination', 'Pagination', /pagination|page break|page preview|page size|page margin/i],
	['export-word', 'Export Word', /export[-\s]?word|docx|word export|word document/i],
	['export-pdf', 'Export PDF', /export[-\s]?pdf|pdf export/i],
	['import-word', 'Import Word', /import[-\s]?word|word import|docx import/i],
	['table', 'Table', /table|cell|row|column|thead|tbody|\btr\b|\btd\b/i],
	['image-media', 'Image/media', /image|media embed|picture|figure|caption|resize|upload/i],
	['selection-marker', 'Selection/markers', /selection|caret|cursor|marker|range|highlight|boundary/i],
	['export-email', 'Email/export transforms', /email|outlook|gmail|inline styles?|export-inline-styles/i],
];

const fixLike = /\b(fix(?:e[ds])?|bug|regression|crash|error|fail(?:ed|s|ure)?|incorrect|wrong|broken|no longer|prevent(?:ed|s)?|resolved|vulnerabilit(?:y|ies)|security|cve-)\b/i;
const rawTerms = [
	'collaboration',
	'comments',
	'track-changes',
	'revision-history',
	'AI',
	'pagination',
	'export-word',
	'export-pdf',
	'import-word',
];

const releases = JSON.parse(readFileSync(input, 'utf8'));
if (!Array.isArray(releases)) {
	throw new TypeError(`Expected ${input} to contain a JSON array of GitHub releases.`);
}

function normalizeWhitespace(value) {
	return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function stripMarkdown(value) {
	return normalizeWhitespace(
		value
			.replace(/<!--[\s\S]*?-->/g, ' ')
			.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
			.replace(/[`*_>#]/g, '')
			.replace(/<[^>]+>/g, ' '),
	);
}

function sectionLevel(line) {
	const match = /^(#{2,6})\s+(.+?)\s*$/.exec(line);
	if (!match) return null;
	return { level: match[1].length, title: stripMarkdown(match[2]) };
}

function classify(text) {
	return featureBuckets.filter(([, , pattern]) => pattern.test(text)).map(([key]) => key);
}

function extractItems(release) {
	const body = release.body ?? '';
	const items = [];
	const lines = body.split(/\r?\n/u);
	const headingStack = [];
	let current = null;
	let fenced = false;

	function sectionPath() {
		return headingStack.map(entry => entry.title).join(' > ');
	}

	function flush() {
		if (!current) return;
		current.text = stripMarkdown(current.rawLines.join(' '));
		delete current.rawLines;
		if (current.text) items.push(current);
		current = null;
	}

	for (const rawLine of lines) {
		const line = rawLine.trimEnd();
		if (/^```/.test(line.trim())) fenced = !fenced;
		if (fenced) {
			if (current) current.rawLines.push(line);
			continue;
		}

		const heading = sectionLevel(line);
		if (heading) {
			flush();
			while (headingStack.length && headingStack.at(-1).level >= heading.level) headingStack.pop();
			headingStack.push(heading);
			continue;
		}

		const section = sectionPath();
		if (/released packages/i.test(section) || /^<details/i.test(line.trim())) {
			flush();
			continue;
		}

		const bullet = /^\s*(?:[*-]|\d+\.)\s+(.+?)\s*$/.exec(line);
		if (bullet) {
			flush();
			current = {
				release: release.tag_name,
				releaseName: release.name,
				publishedAt: release.published_at,
				url: release.html_url,
				section,
				rawLines: [bullet[1]],
			};
			continue;
		}

		if (current && line.trim() && !/^<summary/i.test(line.trim())) {
			current.rawLines.push(line.trim());
		}
	}
	flush();
	return items;
}

const allItems = [];
const stats = {
	input,
	generatedAt: new Date().toISOString(),
	releases: releases.length,
	items: 0,
	fixLikeItems: 0,
	rawTermOccurrences: {},
	byFeatureMention: {},
	byFeatureFix: {},
	byReleaseFix: {},
};
for (const [key, name] of featureBuckets) {
	stats.byFeatureMention[key] = { name, count: 0 };
	stats.byFeatureFix[key] = { name, count: 0 };
}
const fullReleaseText = releases.map(release => release.body ?? '').join('\n');
for (const term of rawTerms) {
	stats.rawTermOccurrences[term] = [...fullReleaseText.matchAll(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'))].length;
}

for (const release of releases) {
	const releaseItems = extractItems(release);
	for (const item of releaseItems) {
		const categories = classify(`${item.section}\n${item.text}`);
		const isFix =
			/bug fixes|fixes|security/i.test(item.section) ||
			(/other improvements and fixes/i.test(item.section) && fixLike.test(item.text)) ||
			fixLike.test(item.text);
		for (const category of categories) {
			stats.byFeatureMention[category].count += 1;
			if (isFix) stats.byFeatureFix[category].count += 1;
		}
		if (isFix) {
			stats.fixLikeItems += 1;
			stats.byReleaseFix[item.release] = (stats.byReleaseFix[item.release] ?? 0) + 1;
		}
		allItems.push({ ...item, isFix, categories });
	}
}
stats.items = allItems.length;

function csvCell(value) {
	const text = Array.isArray(value) ? value.join(';') : String(value ?? '');
	return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const header = ['release', 'publishedAt', 'section', 'isFix', 'categories', 'text', 'url'];
const rows = allItems
	.filter(item => item.isFix || item.categories.length)
	.map(item => header.map(key => csvCell(item[key])).join(','));
writeFileSync(resolve(outDir, 'reference-editor-release-note-risk-items.csv'), `${header.join(',')}\n${rows.join('\n')}\n`);
writeFileSync(resolve(outDir, 'reference-editor-release-note-risk.summary.json'), JSON.stringify(stats, null, 2));

const fixRows = Object.entries(stats.byFeatureFix).sort((a, b) => b[1].count - a[1].count);
const mentionRows = Object.entries(stats.byFeatureMention).sort((a, b) => b[1].count - a[1].count);
const markdown = [
	'# ReferenceEditor release-note risk extraction',
	'',
	`Generated: ${stats.generatedAt}`,
	`Input: \`${input}\``,
	'',
	'## Counts',
	'',
	`- Releases: **${stats.releases}**`,
	`- Bullet/list items extracted outside Released packages blocks: **${stats.items}**`,
	`- Fix-like items: **${stats.fixLikeItems}**`,
	'',
	'## Raw term occurrences in full release-note bodies',
	'',
	'| Term | Occurrences |',
	'|---|---:|',
	...Object.entries(stats.rawTermOccurrences).map(([term, count]) => `| ${term} | ${count} |`),
	'',
	'## Fix-like items by feature bucket',
	'',
	'| Feature | Fix-like items |',
	'|---|---:|',
	...fixRows.map(([, info]) => `| ${info.name} | ${info.count} |`),
	'',
	'## All release-note mentions by feature bucket',
	'',
	'| Feature | Mentioned items |',
	'|---|---:|',
	...mentionRows.map(([, info]) => `| ${info.name} | ${info.count} |`),
	'',
	'## Files',
	'',
	`- \`${resolve(outDir, 'reference-editor-release-note-risk-items.csv')}\``,
	`- \`${resolve(outDir, 'reference-editor-release-note-risk.summary.json')}\``,
	'',
];
writeFileSync(resolve(outDir, 'ReferenceEditor_RELEASE_NOTES.md'), markdown.join('\n'));

console.log(
	JSON.stringify(
		{
			outDir,
			releases: stats.releases,
			items: stats.items,
			fixLikeItems: stats.fixLikeItems,
			fixRows: fixRows.map(([key, info]) => [key, info.count]),
			mentionRows: mentionRows.map(([key, info]) => [key, info.count]),
		},
		null,
		2,
	),
);
