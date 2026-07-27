// SPDX-License-Identifier: MIT
// revision-history 纯函数单元测试

import { describe, expect, it } from 'vitest';
import {
	normalizeRevisionId,
	normalizeRevisionAuthor,
	normalizeRevisionName,
	createRevision,
	cloneRevision,
	diffData,
	diffRevisions,
	cloneDiffResult,
	REVISION_ID_PREFIX,
} from '../src/index.js';

describe('normalizeRevisionId', () => {
	it('生成带前缀的ID', () => {
		const id = normalizeRevisionId();
		expect(id.startsWith(REVISION_ID_PREFIX)).toBe(true);
	});

	it('保留合法字符', () => {
		const id = normalizeRevisionId('my-revision-123');
		expect(id).toBe(`${REVISION_ID_PREFIX}my-revision-123`);
	});

	it('替换非法字符为连字符', () => {
		const id = normalizeRevisionId('hello world!@#');
		expect(id).toContain(REVISION_ID_PREFIX);
		expect(id).not.toContain(' ');
		expect(id).not.toContain('!');
	});

	it('空字符串生成随机ID', () => {
		const id = normalizeRevisionId('');
		expect(id.startsWith(REVISION_ID_PREFIX)).toBe(true);
		expect(id.length).toBeGreaterThan(REVISION_ID_PREFIX.length);
	});

	it('截断超长ID', () => {
		const longId = 'a'.repeat(200);
		const id = normalizeRevisionId(longId);
		expect(id.length).toBeLessThanOrEqual(96 + REVISION_ID_PREFIX.length);
	});

	it('去除revision:前缀', () => {
		const id = normalizeRevisionId('revision:my-id');
		expect(id).toBe(`${REVISION_ID_PREFIX}my-id`);
	});
});

describe('normalizeRevisionAuthor', () => {
	it('完整author对象原样返回', () => {
		const author = normalizeRevisionAuthor({ id: 'alice', name: 'Alice', color: '#ff0000' });
		expect(author).toEqual({ id: 'alice', name: 'Alice', color: '#ff0000' });
	});

	it('缺少name时用id替代', () => {
		const author = normalizeRevisionAuthor({ id: 'bob' });
		expect(author.name).toBe('bob');
	});

	it('undefined输入返回anonymous', () => {
		const author = normalizeRevisionAuthor(undefined);
		expect(author.id).toBe('anonymous');
		// name defaults to id when no name provided
		expect(typeof author.name).toBe('string');
		expect(author.name.length).toBeGreaterThan(0);
	});

	it('空color不包含在结果中', () => {
		const author = normalizeRevisionAuthor({ id: 'x', name: 'X', color: '' });
		expect(author).not.toHaveProperty('color');
	});
});

describe('normalizeRevisionName', () => {
	it('正常名称原样返回', () => {
		expect(normalizeRevisionName('Draft 1')).toBe('Draft 1');
	});

	it('空名称用fallback', () => {
		expect(normalizeRevisionName('')).toBe('Untitled revision');
	});

	it('自定义fallback', () => {
		expect(normalizeRevisionName(null, 'Custom')).toBe('Custom');
	});

	it('trim空白', () => {
		expect(normalizeRevisionName('  Hello  ')).toBe('Hello');
	});
});

describe('createRevision', () => {
	it('创建完整revision', () => {
		const rev = createRevision(
			{ data: '<p>Hello</p>', name: 'v1', author: { id: 'alice', name: 'Alice' } },
			undefined,
			() => 1000,
		);
		expect(rev.data).toBe('<p>Hello</p>');
		expect(rev.name).toBe('v1');
		expect(rev.author.id).toBe('alice');
		expect(rev.id.startsWith(REVISION_ID_PREFIX)).toBe(true);
		expect(rev.automatic).toBe(false);
	});

	it('fallback author生效', () => {
		const rev = createRevision(
			{ data: '<p>Hello</p>' },
			{ id: 'fallback', name: 'Fallback User' },
		);
		expect(rev.author.id).toBe('fallback');
	});

	it('automatic标记', () => {
		const rev = createRevision({ data: '', automatic: true }, undefined);
		expect(rev.automatic).toBe(true);
	});

	it('自定义createdAt', () => {
		const rev = createRevision(
			{ data: '', createdAt: '2024-01-01T00:00:00Z' },
			undefined,
		);
		expect(rev.createdAt).toBe('2024-01-01T00:00:00Z');
	});
});

describe('cloneRevision', () => {
	it('深拷贝revision', () => {
		const rev = createRevision(
			{ data: '<p>Test</p>', author: { id: 'alice', name: 'Alice' } },
			undefined,
		);
		const cloned = cloneRevision(rev);
		expect(cloned).toEqual(rev);
		expect(cloned).not.toBe(rev);
		expect(cloned.author).not.toBe(rev.author);
	});
});

describe('diffData', () => {
	it('相同文本返回单个equal操作', () => {
		const ops = diffData('hello', 'hello');
		expect(ops).toEqual([{ type: 'equal', text: 'hello' }]);
	});

	it('空字符串对空字符串返回空数组', () => {
		expect(diffData('', '')).toEqual([]);
	});

	it('纯插入', () => {
		const ops = diffData('', 'hello');
		expect(ops).toEqual([{ type: 'insert', text: 'hello' }]);
	});

	it('纯删除', () => {
		const ops = diffData('hello', '');
		expect(ops).toEqual([{ type: 'delete', text: 'hello' }]);
	});

	it('部分修改', () => {
		const ops = diffData('hello world', 'hello earth');
		const types = ops.map(o => o.type);
		expect(types).toContain('equal');
		expect(types.some(t => t === 'insert' || t === 'delete')).toBe(true);
	});

	it('HTML文本diff正确token化', () => {
		const ops = diffData('<p>Hello</p>', '<p>World</p>');
		// 应该识别出<p>和</p>标签是equal
		const equalTexts = ops.filter(o => o.type === 'equal').map(o => o.text).join('');
		expect(equalTexts).toContain('<p>');
		expect(equalTexts).toContain('</p>');
	});

	it('大文本用prefix-suffix fallback不崩溃', () => {
		// 创建超过MAX_LCS_MATRIX_CELLS的输入
		const longA = Array.from({ length: 1000 }, (_, i) => `word${i}`).join(' ');
		const longB = Array.from({ length: 1000 }, (_, i) => `word${i + 500}`).join(' ');
		const ops = diffData(longA, longB);
		expect(ops.length).toBeGreaterThan(0);
	});
});

describe('diffRevisions', () => {
	it('对比两个revision', () => {
		const from = createRevision({ data: '<p>Hello</p>', name: 'v1' }, undefined);
		const to = createRevision({ data: '<p>World</p>', name: 'v2' }, undefined);
		const result = diffRevisions(from, to);

		expect(result.from.name).toBe('v1');
		expect(result.to.name).toBe('v2');
		expect(result.operations.length).toBeGreaterThan(0);
		expect(result.stats.addedCharacters).toBeGreaterThan(0);
		expect(result.stats.deletedCharacters).toBeGreaterThan(0);
	});

	it('相同revision对比stats全零变化', () => {
		const rev = createRevision({ data: '<p>Same</p>' }, undefined);
		const result = diffRevisions(rev, cloneRevision(rev));
		expect(result.stats.addedCharacters).toBe(0);
		expect(result.stats.deletedCharacters).toBe(0);
		expect(result.stats.unchangedCharacters).toBeGreaterThan(0);
	});
});

describe('cloneDiffResult', () => {
	it('深拷贝diff result', () => {
		const from = createRevision({ data: '<p>A</p>' }, undefined);
		const to = createRevision({ data: '<p>B</p>' }, undefined);
		const diff = diffRevisions(from, to);
		const cloned = cloneDiffResult(diff);

		expect(cloned).toEqual(diff);
		expect(cloned).not.toBe(diff);
		expect(cloned.from).not.toBe(diff.from);
		expect(cloned.to).not.toBe(diff.to);
		expect(cloned.stats).not.toBe(diff.stats);
	});
});
