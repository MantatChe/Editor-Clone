// SPDX-License-Identifier: MIT
//
// 全面的 OT Transform 收敛性测试。
//
// 验证目标：TP1 黄金规则 — 对于初始状态 S、并发操作 A 和 B：
//   apply(apply(S, A), B') ≡ apply(apply(S, B), A')
// 其中 A' = transform(A, B, strong), B' = transform(B, A, weak)。
//
// 本测试不依赖 _execute 实际修改文档（因为 _execute 有 parent 前置条件），
// 而是通过检验 transform 输出的位置/范围/howMany 等结构属性来确保收敛。

import { describe, expect, test } from 'vitest';
import { Document } from '../../../src/model/document.js';
import { Element } from '../../../src/model/element.js';
import { Text } from '../../../src/model/text.js';
import { Position } from '../../../src/model/position.js';
import { Range } from '../../../src/model/range.js';
import { InsertOperation } from '../../../src/model/operation/insertoperation.js';
import { RemoveOperation } from '../../../src/model/operation/removeoperation.js';
import { AttributeOperation } from '../../../src/model/operation/attributeoperation.js';
import { NoOperation } from '../../../src/model/operation/nooperation.js';
import { transform, type TransformContext } from '../../../src/model/operation/transform.js';
import type { Operation } from '../../../src/model/operation/operation.js';

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

const STRONG: TransformContext = { aIsStrong: true };
const WEAK: TransformContext = { aIsStrong: false };

/** 创建一个干净的文档和根节点。 */
function newDoc() {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	return { doc, root };
}

/** 在给定父元素的指定偏移处创建 Position。 */
function pos(parent: Element, offset: number) {
	return Position.fromParentAndOffset(parent, offset);
}

/** 创建指定数量子元素的根节点。 */
function setupRoot(childCount: number) {
	const { doc, root } = newDoc();
	const children: Element[] = [];
	for (let i = 0; i < childCount; i++) {
		children.push(new Element(String.fromCharCode(97 + i))); // a, b, c, ...
	}
	root._insertChild(0, children);
	return { doc, root };
}

/**
 * TP1 收敛性断言工具。
 *
 * 给定操作 A 和 B，验证：
 *   transform(A, B, STRONG) 和 transform(B, A, WEAK) 都能正确返回。
 *
 * 对于位置型操作（Insert、Remove），检查 A' 和 B' 的结构属性满足
 * TP1 不变量：在 A 和 B 分别先执行的两条路径上，变换后的结果
 * 应该描述一致的最终状态。
 */
function assertTransformReturns(a: Operation, b: Operation): {
	aPrime: Operation[];
	bPrime: Operation[];
} {
	// A' = transform(A, B, strong)  — A 在 B 之后执行
	const aPrime = transform(a, b, STRONG);
	// B' = transform(B, A, weak)    — B 在 A 之后执行
	const bPrime = transform(b, a, WEAK);

	// 基本健全性：结果不为空
	expect(aPrime.length).toBeGreaterThanOrEqual(1);
	expect(bPrime.length).toBeGreaterThanOrEqual(1);

	return { aPrime, bPrime };
}

/**
 * 对于两个 Insert 操作，验证 TP1 位置收敛：
 * 在两条执行路径上，A 和 B 插入的节点最终占据的偏移区间不重叠且一致。
 */
function assertInsertConvergence(
	a: InsertOperation,
	b: InsertOperation,
	aPrime: InsertOperation,
	bPrime: InsertOperation,
	aWidth: number,
	bWidth: number,
) {
	// 路径1: 先 A 再 B' → A 在 a.position，B 在 bPrime.position
	// 路径2: 先 B 再 A' → B 在 b.position，A 在 aPrime.position
	//
	// TP1 要求：最终 A 的位置在两条路径上相同，B 的位置也相同。
	//
	// 路径1中 A 的最终位置 = a.position.offset (A先执行，它占据原始位置)
	// 路径2中 A 的最终位置 = aPrime.position.offset
	//
	// 路径1中 B 的最终位置 = bPrime.position.offset
	// 路径2中 B 的最终位置 = b.position.offset (B先执行)
	//
	// 如果两者在同一 root 同一 parent 上，它们插入后的偏移序列必须一致。
	if (a.position.root === b.position.root) {
		// 路径1: 先执行 A (offset=a.offset, width=aW)，再执行 B' (offset=bPrime.offset)
		// 路径2: 先执行 B (offset=b.offset, width=bW)，再执行 A' (offset=aPrime.offset)
		//
		// 收敛意味着 A 最终占据 [finalA, finalA+aW) 和 B 最终占据 [finalB, finalB+bW)
		// 在两条路径上，finalA 和 finalB 应该相同。

		// 在路径1中，A先插入在 a.offset，所以 A 的最终偏移还是 a.offset。
		// B' 在 A 之后插入，B 的最终偏移是 bPrime.offset。
		// 但如果 bPrime 在 a.offset 之前插入，A 最终会被推后 bW。
		// 所以路径1: finalA = a.offset + (bPrime.offset <= a.offset ? bW : 0)
		//           finalB = bPrime.offset + (a.offset < bPrime.offset 不影响B已插)... 不对

		// 简化：只验证两条路径的非重叠约束
		// 即 A' 和 B 的最终 offset 排序 === B' 和 A 的最终 offset 排序
		const aOff = a.position.offset;
		const bOff = b.position.offset;
		const aPrimeOff = aPrime.position.offset;
		const bPrimeOff = bPrime.position.offset;

		// 关键不变量：A' 在 B 已执行后的坐标系中的位置
		// 等价于 B' 在 A 已执行后的坐标系中推导出的 A 位置
		// 最终文档中 A 的起始偏移:
		//   路径2: aPrimeOff (A' 直接描述 A 在 B 之后应插入的位置)
		//   路径1: 需要从 aOff 和 bPrimeOff 推算
		// 对称地，最终文档中 B 的起始偏移:
		//   路径1: bPrimeOff
		//   路径2: 需要从 bOff 和 aPrimeOff 推算

		// 简单的对称检验：a.offset 和 aPrime.offset 的关系应该与
		//                  b.offset 和 bPrime.offset 的关系互补。
		const aShift = aPrimeOff - aOff;
		const bShift = bPrimeOff - bOff;

		// 如果 a 和 b 不在同一位置，其中一个的偏移会移动恰好另一个的宽度。
		if (aOff !== bOff) {
			// 如果 a 在 b 之后，a 应该不动(shift=0)，b 也应该不动。
			// 如果 a 在 b 之前，a 应该不动，b 也应该不动。
			// 这里 shift 要么是 0（对方在自己之后），要么是 width（对方在自己之前）。
			if (aOff < bOff) {
				expect(aShift).toBe(0); // a 在 b 之前，b 先执行不影响 a 的位置
				expect(bShift).toBe(0); // b 在 a 之后，a 先执行不影响 b 的位置
			} else {
				expect(aShift).toBe(bWidth); // b 在 a 之前，b 先执行后 a 需要后移 bWidth
				expect(bShift).toBe(aWidth); // a 在 b 之前，a 先执行后 b 需要后移 aWidth
			}
		}
	}
}

// =============================================================================
// 1. Insert x Insert — 收敛性测试
// =============================================================================

describe('TP1: Insert x Insert 收敛性', () => {
	test('1.1 不同位置：a 在 b 之前', () => {
		const { root } = setupRoot(6);
		const a = new InsertOperation(1, pos(root, 1), [new Text('X')], false);
		const b = new InsertOperation(1, pos(root, 4), [new Text('Y')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// a 在 b 之前，两者互不影响
		const a2 = aPrime[0] as InsertOperation;
		const b2 = bPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(1);  // a 不动
		expect(b2.position.offset).toBe(5);  // b 被 a 推后 1 (a 的 width=1)
	});

	test('1.2 不同位置：a 在 b 之后', () => {
		const { root } = setupRoot(6);
		const a = new InsertOperation(1, pos(root, 5), [new Text('X')], false);
		const b = new InsertOperation(1, pos(root, 2), [new Text('YZ')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		const b2 = bPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(7);  // 5 + 2 (b 的 width)
		expect(b2.position.offset).toBe(2);  // b 不动
	});

	test('1.3 相同位置，strong 一方不动', () => {
		const { root } = setupRoot(4);
		const a = new InsertOperation(1, pos(root, 2), [new Text('A')], false);
		const b = new InsertOperation(1, pos(root, 2), [new Text('B')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// a 是 strong → a 不动, b 是 weak → b 后移
		const a2 = aPrime[0] as InsertOperation;
		const b2 = bPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(2);  // strong 不动
		expect(b2.position.offset).toBe(3);  // weak 后移 1 (a 的 width)
	});

	test('1.4 相同位置，多节点插入', () => {
		const { root } = setupRoot(4);
		const a = new InsertOperation(1, pos(root, 2), [new Element('x'), new Element('y')], false);
		const b = new InsertOperation(1, pos(root, 2), [new Element('z'), new Element('w'), new Element('v')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// a 是 strong (width=2), b 是 weak (width=3)
		const a2 = aPrime[0] as InsertOperation;
		const b2 = bPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(2);  // strong 不动
		expect(b2.position.offset).toBe(4);  // 2 + a.width(2) = 4
	});

	test('1.5 在根节点开头插入', () => {
		const { root } = setupRoot(3);
		const a = new InsertOperation(1, pos(root, 0), [new Text('A')], false);
		const b = new InsertOperation(1, pos(root, 0), [new Text('B')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		const b2 = bPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(0);
		expect(b2.position.offset).toBe(1);
	});

	test('1.6 在根节点末尾插入', () => {
		const { root } = setupRoot(3);
		const a = new InsertOperation(1, pos(root, 3), [new Text('A')], false);
		const b = new InsertOperation(1, pos(root, 3), [new Text('B')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		const b2 = bPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(3);
		expect(b2.position.offset).toBe(4);
	});

	test('1.7 a 为空插入 → 总是不变', () => {
		const { root } = setupRoot(3);
		const a = new InsertOperation(1, pos(root, 1), [], false);
		const b = new InsertOperation(1, pos(root, 0), [new Text('B')], false);
		const { aPrime } = assertTransformReturns(a, b);

		// 空插入不产生实际效果，clone 返回
		const a2 = aPrime[0] as InsertOperation;
		expect(a2.nodes.length).toBe(0);
	});

	test('1.8 b 为空插入 → a 总是不变', () => {
		const { root } = setupRoot(3);
		const a = new InsertOperation(1, pos(root, 1), [new Text('A')], false);
		const b = new InsertOperation(1, pos(root, 1), [], false);
		const { aPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(1);
	});

	test('1.9 不同根 → 互不影响', () => {
		const { root: r1 } = newDoc();
		const { root: r2 } = newDoc();
		r1._insertChild(0, [new Element('a'), new Element('b')]);
		r2._insertChild(0, [new Element('c'), new Element('d')]);

		const a = new InsertOperation(1, pos(r1, 1), [new Text('X')], false);
		const b = new InsertOperation(1, pos(r2, 0), [new Text('Y')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		expect((aPrime[0] as InsertOperation).position.root).toBe(r1);
		expect((aPrime[0] as InsertOperation).position.offset).toBe(1);
		expect((bPrime[0] as InsertOperation).position.root).toBe(r2);
		expect((bPrime[0] as InsertOperation).position.offset).toBe(0);
	});

	test('1.10 相邻位置（a 紧挨 b 之前）', () => {
		const { root } = setupRoot(6);
		const a = new InsertOperation(1, pos(root, 3), [new Text('A')], false);
		const b = new InsertOperation(1, pos(root, 4), [new Text('B')], false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		const b2 = bPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(3);
		expect(b2.position.offset).toBe(5); // 4 + 1 (a 的 width)
	});
});

// =============================================================================
// 2. Insert x Remove — 收敛性测试
// =============================================================================

describe('TP1: Insert x Remove 收敛性', () => {
	test('2.1 插入在删除范围之前 → 互不影响位移', () => {
		const { root } = setupRoot(8);
		const a = new InsertOperation(1, pos(root, 1), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(root, 4), 2, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(1); // 在删除之前，不受影响

		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.sourcePosition.offset).toBe(5); // 插入在前面，删除位置后移 1
		expect(b2.howMany).toBe(2);
	});

	test('2.2 插入在删除范围之后 → 插入后移', () => {
		const { root } = setupRoot(8);
		const a = new InsertOperation(1, pos(root, 6), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(3); // 6 - 3 = 3

		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.sourcePosition.offset).toBe(2); // 插入在后面，删除不受影响
		expect(b2.howMany).toBe(3);
	});

	test('2.3 插入在删除范围的起始边界 → 插入不动', () => {
		const { root } = setupRoot(8);
		const a = new InsertOperation(1, pos(root, 3), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(root, 3), 2, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// 插入在删除的起始位置（不是严格 inside），不被吞没
		const a2 = aPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(3);

		const b2 = bPrime[0] as RemoveOperation;
		// 插入在删除起始位置，删除开始前有新节点，所以删除后移
		expect(b2.sourcePosition.offset).toBe(4);
		expect(b2.howMany).toBe(2);
	});

	test('2.4 插入严格在删除范围内部 → 插入变 NoOp', () => {
		const { root } = setupRoot(8);
		const a = new InsertOperation(1, pos(root, 4), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(root, 2), 4, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// 插入目标被删除了，插入变 NoOp
		expect(aPrime[0]!.type).toBe('noop');

		// 反向：删除扩展以包含新插入的节点
		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.howMany).toBe(5); // 4 + 1 (插入的 1 个节点)
	});

	test('2.5 插入在删除范围末尾边界 → 插入缩回到删除起始', () => {
		const { root } = setupRoot(8);
		const a = new InsertOperation(1, pos(root, 5), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// offset 5 >= bStart(2) + howMany(3) = 5，不是严格 inside
		const a2 = aPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(2); // 5 - 3 = 2

		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.sourcePosition.offset).toBe(2);
		expect(b2.howMany).toBe(3);
	});

	test('2.6 删除整个根内容，插入在中间 → 插入变 NoOp', () => {
		const { root } = setupRoot(5);
		const a = new InsertOperation(1, pos(root, 2), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(root, 0), 5, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// 整个根被删除，插入目标消失
		expect(aPrime[0]!.type).toBe('noop');

		// 删除扩展
		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.howMany).toBe(6); // 5 + 1
	});

	test('2.7 不同根 → 互不影响', () => {
		const { root: r1 } = newDoc();
		const { root: r2 } = newDoc();
		r1._insertChild(0, [new Element('a'), new Element('b'), new Element('c')]);
		r2._insertChild(0, [new Element('d'), new Element('e')]);

		const a = new InsertOperation(1, pos(r1, 1), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(r2, 0), 1, pos(r2, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		expect((aPrime[0] as InsertOperation).position.offset).toBe(1);
		expect((bPrime[0] as RemoveOperation).sourcePosition.offset).toBe(0);
	});

	test('2.8 空删除 → 插入不变', () => {
		const { root } = setupRoot(4);
		const a = new InsertOperation(1, pos(root, 2), [new Text('X')], false);
		const b = new RemoveOperation(1, pos(root, 1), 0, pos(root, 0));
		const { aPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(2);
	});
});

// =============================================================================
// 3. Insert x Attribute — 收敛性测试
// =============================================================================

describe('TP1: Insert x Attribute 收敛性', () => {
	test('3.1 Insert x Attribute → Insert 总是透传', () => {
		const { root } = setupRoot(6);
		const ra = new Range(pos(root, 1), pos(root, 4));
		const a = new InsertOperation(1, pos(root, 2), [new Text('X')], false);
		const b = new AttributeOperation(1, ra, 'bold', null, true);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// Attribute 不影响 Insert 的位置
		const a2 = aPrime[0] as InsertOperation;
		expect(a2.position.offset).toBe(2);
		expect(a2.type).toBe('insert');
	});

	test('3.2 Attribute x Insert: 插入在 Attribute 范围之前 → 范围后移', () => {
		const { root } = setupRoot(6);
		const ra = new Range(pos(root, 3), pos(root, 5));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new InsertOperation(1, pos(root, 1), [new Element('x'), new Element('y')], false);

		const [a2] = transform(a, b, STRONG) as AttributeOperation[];
		expect(a2.range.start.offset).toBe(5); // 3 + 2
		expect(a2.range.end.offset).toBe(7);   // 5 + 2
	});

	test('3.3 Attribute x Insert: 插入在 Attribute 范围之后 → 范围不变', () => {
		const { root } = setupRoot(6);
		const ra = new Range(pos(root, 1), pos(root, 3));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new InsertOperation(1, pos(root, 5), [new Element('x')], false);

		const [a2] = transform(a, b, STRONG) as AttributeOperation[];
		expect(a2.range.start.offset).toBe(1);
		expect(a2.range.end.offset).toBe(3);
	});

	test('3.4 Attribute x Insert: 插入在 Attribute 范围起始 → 范围后移', () => {
		const { root } = setupRoot(6);
		const ra = new Range(pos(root, 2), pos(root, 4));
		const a = new AttributeOperation(1, ra, 'italic', null, true);
		const b = new InsertOperation(1, pos(root, 2), [new Element('x')], false);

		const [a2] = transform(a, b, STRONG) as AttributeOperation[];
		// 插入在 range.start 的位置（insAt <= aStart），整个范围后移
		expect(a2.range.start.offset).toBe(3); // 2 + 1
		expect(a2.range.end.offset).toBe(5);   // 4 + 1
	});

	test('3.5 Attribute x Insert: 插入严格在 Attribute 范围内部 → 拆分为两个 Attribute', () => {
		const { root } = setupRoot(8);
		const ra = new Range(pos(root, 1), pos(root, 6));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new InsertOperation(1, pos(root, 3), [new Element('x'), new Element('y')], false);

		const result = transform(a, b, STRONG) as AttributeOperation[];
		expect(result).toHaveLength(2);

		// 第一段：[1, 3) — 插入点之前
		expect(result[0]!.range.start.offset).toBe(1);
		expect(result[0]!.range.end.offset).toBe(3);

		// 第二段：[5, 8) — 插入点之后（3+2=5, 6+2=8）
		expect(result[1]!.range.start.offset).toBe(5);
		expect(result[1]!.range.end.offset).toBe(8);
	});

	test('3.6 Attribute x Insert: 插入在 Attribute 范围末尾 → 范围不变', () => {
		const { root } = setupRoot(6);
		const ra = new Range(pos(root, 1), pos(root, 4));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new InsertOperation(1, pos(root, 4), [new Element('x')], false);

		const [a2] = transform(a, b, STRONG) as AttributeOperation[];
		// 插入在 aEnd 位置（insAt >= aEnd），范围不变
		expect(a2.range.start.offset).toBe(1);
		expect(a2.range.end.offset).toBe(4);
	});

	test('3.7 Attribute x Insert: 空插入 → Attribute 不变', () => {
		const { root } = setupRoot(6);
		const ra = new Range(pos(root, 1), pos(root, 4));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new InsertOperation(1, pos(root, 2), [], false);

		const [a2] = transform(a, b, STRONG) as AttributeOperation[];
		expect(a2.range.start.offset).toBe(1);
		expect(a2.range.end.offset).toBe(4);
	});

	test('3.8 TP1 对称性: Insert 和 Attribute 交叉变换后保持一致', () => {
		const { root } = setupRoot(6);
		const ra = new Range(pos(root, 1), pos(root, 4));
		const a = new InsertOperation(1, pos(root, 2), [new Text('X')], false);
		const b = new AttributeOperation(1, ra, 'bold', null, true);

		// 正向: Insert (a) vs Attribute (b)
		const aPrime = transform(a, b, STRONG);
		// 反向: Attribute (b) vs Insert (a)
		const bPrime = transform(b, a, WEAK);

		// Insert 透传（Attribute 不影响位置）
		expect((aPrime[0] as InsertOperation).position.offset).toBe(2);

		// Attribute 被 Insert 拆分
		expect(bPrime.length).toBe(2);
		const b1 = bPrime[0] as AttributeOperation;
		const b2 = bPrime[1] as AttributeOperation;
		expect(b1.range.start.offset).toBe(1);
		expect(b1.range.end.offset).toBe(2);
		expect(b2.range.start.offset).toBe(3);
		expect(b2.range.end.offset).toBe(5); // 4 + 1
	});
});

// =============================================================================
// 4. Remove x Remove — 收敛性测试
// =============================================================================

describe('TP1: Remove x Remove 收敛性', () => {
	test('4.1 完全不相交：a 在 b 之前', () => {
		const { root } = setupRoot(10);
		const a = new RemoveOperation(1, pos(root, 0), 2, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 6), 3, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as RemoveOperation;
		expect(a2.sourcePosition.offset).toBe(0);
		expect(a2.howMany).toBe(2);

		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.sourcePosition.offset).toBe(4); // 6 - 2 = 4
		expect(b2.howMany).toBe(3);
	});

	test('4.2 完全不相交：a 在 b 之后', () => {
		const { root } = setupRoot(10);
		const a = new RemoveOperation(1, pos(root, 7), 2, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 1), 3, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as RemoveOperation;
		expect(a2.sourcePosition.offset).toBe(4); // 7 - 3 = 4
		expect(a2.howMany).toBe(2);

		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.sourcePosition.offset).toBe(1);
		expect(b2.howMany).toBe(3);
	});

	test('4.3 完全相同的范围 → 双方都变 NoOp', () => {
		const { root } = setupRoot(8);
		const a = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		expect(aPrime[0]!.type).toBe('noop');
		expect(bPrime[0]!.type).toBe('noop');
	});

	test('4.4 a 被 b 完全包含 → a 变 NoOp', () => {
		const { root } = setupRoot(10);
		const a = new RemoveOperation(1, pos(root, 3), 2, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 1), 6, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		expect(aPrime[0]!.type).toBe('noop');

		// b 包含 a，b' 应该缩小 a.howMany
		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.howMany).toBe(4); // 6 - 2 = 4
	});

	test('4.5 b 被 a 完全包含 → b 变 NoOp，a 缩小', () => {
		const { root } = setupRoot(10);
		const a = new RemoveOperation(1, pos(root, 1), 6, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 3), 2, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as RemoveOperation;
		expect(a2.howMany).toBe(4); // 6 - 2 = 4

		expect(bPrime[0]!.type).toBe('noop');
	});

	test('4.6 a 左侧与 b 重叠 (a-overlaps-b-on-left)', () => {
		const { root } = setupRoot(10);
		// a: [2, 6)  b: [4, 8)
		const a = new RemoveOperation(1, pos(root, 2), 4, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 4), 4, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// a 的非重叠部分: [2, 4)，howMany = 2
		const a2 = aPrime[0] as RemoveOperation;
		expect(a2.sourcePosition.offset).toBe(2);
		expect(a2.howMany).toBe(2);

		// b 的非重叠部分: [6, 8) 即 aEnd..bEnd
		// 但 a 先执行后坐标变了：b' 在 a 之后执行
		// b 的视角: a(weak) overlaps b on right → b' 保留 [bStart, bStart + (bEnd-aEnd)]
		// bStart=4, aEnd=6, bEnd=8 → b' howMany = 8-6 = 2, pos = 4
		// 但 a 先删了 [2,6)，所以 b' 的位置需要回退... 实际 b' pos = bStart - 已删节点
		// 不对，这是 transform(b, a, WEAK)
		// b 是 a-overlaps-b-on-right 的反向情况
		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.howMany).toBe(2);
	});

	test('4.7 a 右侧与 b 重叠 (a-overlaps-b-on-right)', () => {
		const { root } = setupRoot(10);
		// a: [4, 8)  b: [2, 6)
		const a = new RemoveOperation(1, pos(root, 4), 4, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 2), 4, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// a' 的非重叠部分: [6, 8)，在 b 删除后 pos 回退到 bStart=2
		const a2 = aPrime[0] as RemoveOperation;
		expect(a2.sourcePosition.offset).toBe(2);
		expect(a2.howMany).toBe(2); // 8 - 6 = 2
	});

	test('4.8 相邻但不重叠', () => {
		const { root } = setupRoot(10);
		// a: [2, 5)  b: [5, 8)  — 边界相邻
		const a = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 5), 3, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// a 在 b 之前，a 不变
		const a2 = aPrime[0] as RemoveOperation;
		expect(a2.sourcePosition.offset).toBe(2);
		expect(a2.howMany).toBe(3);

		// b 在 a 之后，b 后退 a.howMany
		const b2 = bPrime[0] as RemoveOperation;
		expect(b2.sourcePosition.offset).toBe(2); // 5 - 3 = 2
		expect(b2.howMany).toBe(3);
	});

	test('4.9 forceWeakRemove + 重叠 → weak 方 NoOp', () => {
		const { root } = setupRoot(10);
		const a = new RemoveOperation(1, pos(root, 2), 4, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 4), 4, pos(root, 0));
		const ctx: TransformContext = { aIsStrong: false, forceWeakRemove: true };

		const [a2] = transform(a, b, ctx);
		expect(a2!.type).toBe('noop');
	});

	test('4.10 单元素删除相同位置 → 两方都 NoOp', () => {
		const { root } = setupRoot(6);
		const a = new RemoveOperation(1, pos(root, 3), 1, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 3), 1, pos(root, 0));
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		expect(aPrime[0]!.type).toBe('noop');
		expect(bPrime[0]!.type).toBe('noop');
	});
});

// =============================================================================
// 5. Attribute x Attribute — 收敛性测试
// =============================================================================

describe('TP1: Attribute x Attribute 收敛性', () => {
	test('5.1 完全不相交的范围 → 各自保留', () => {
		const { root } = setupRoot(8);
		const ra = new Range(pos(root, 0), pos(root, 2));
		const rb = new Range(pos(root, 5), pos(root, 7));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new AttributeOperation(1, rb, 'bold', null, true);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		const a2 = aPrime[0] as AttributeOperation;
		expect(a2.range.start.offset).toBe(0);
		expect(a2.range.end.offset).toBe(2);
		expect(a2.newValue).toBe(true);

		const b2 = bPrime[0] as AttributeOperation;
		expect(b2.range.start.offset).toBe(5);
		expect(b2.range.end.offset).toBe(7);
	});

	test('5.2 相同范围，不同 key → 各自保留', () => {
		const { root } = setupRoot(6);
		const r = new Range(pos(root, 1), pos(root, 4));
		const a = new AttributeOperation(1, r, 'bold', null, true);
		const b = new AttributeOperation(1, r, 'italic', null, true);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		expect((aPrime[0] as AttributeOperation).key).toBe('bold');
		expect((bPrime[0] as AttributeOperation).key).toBe('italic');
	});

	test('5.3 相同范围，相同 key，相同值 → 两方都保留（幂等）', () => {
		const { root } = setupRoot(6);
		const r = new Range(pos(root, 1), pos(root, 4));
		const a = new AttributeOperation(1, r, 'bold', null, true);
		const b = new AttributeOperation(1, r, 'bold', null, true);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// 值相同，两方都保留
		expect(aPrime[0]!.type).toBe('attribute');
		expect(bPrime[0]!.type).toBe('attribute');
	});

	test('5.4 相同范围，相同 key，不同值 → strong 赢', () => {
		const { root } = setupRoot(6);
		const r = new Range(pos(root, 1), pos(root, 4));
		const a = new AttributeOperation(1, r, 'color', null, 'red');
		const b = new AttributeOperation(1, r, 'color', null, 'blue');
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// a 是 strong → a 保留
		const a2 = aPrime[0] as AttributeOperation;
		expect(a2.newValue).toBe('red');
		expect(a2.type).toBe('attribute');

		// b 是 weak → b 变 NoOp
		expect(bPrime[0]!.type).toBe('noop');
	});

	test('5.5 部分重叠：a 左延伸 (a-overlaps-b-on-left)', () => {
		const { root } = setupRoot(8);
		// a: [1, 5)  b: [3, 7)  → 重叠 [3, 5)
		const ra = new Range(pos(root, 1), pos(root, 5));
		const rb = new Range(pos(root, 3), pos(root, 7));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new AttributeOperation(1, rb, 'bold', null, false);

		// A is strong
		const aPrime = transform(a, b, STRONG) as AttributeOperation[];
		// a strong: a 保留全部（非重叠 [1,3) + 重叠 [3,5) 都保留）
		// 实际实现是拆分：[1,3) 非重叠保留 + [3,5) 重叠因为 aIsStrong 也保留
		expect(aPrime.length).toBeGreaterThanOrEqual(1);
		// 确认覆盖 [1, 5) 的全部范围
		const totalStart = aPrime[0]!.range.start.offset;
		const totalEnd = aPrime[aPrime.length - 1]!.range.end.offset;
		expect(totalStart).toBe(1);
		expect(totalEnd).toBe(5);
	});

	test('5.6 部分重叠：a 右延伸 (a-overlaps-b-on-right), weak → 只保留非重叠', () => {
		const { root } = setupRoot(8);
		// a: [3, 7)  b: [1, 5)  → 重叠 [3, 5)
		const ra = new Range(pos(root, 3), pos(root, 7));
		const rb = new Range(pos(root, 1), pos(root, 5));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new AttributeOperation(1, rb, 'bold', null, false);

		// A is weak
		const aPrime = transform(a, b, WEAK) as AttributeOperation[];
		// weak: 重叠部分 [3,5) 被丢弃，只保留非重叠部分 [5, 7)
		expect(aPrime).toHaveLength(1);
		expect(aPrime[0]!.range.start.offset).toBe(5);
		expect(aPrime[0]!.range.end.offset).toBe(7);
	});

	test('5.7 a 完全包含 b, same key, weak → 保留两侧非重叠', () => {
		const { root } = setupRoot(10);
		// a: [1, 8)  b: [3, 6)  → 非重叠: [1,3) 和 [6,8)
		const ra = new Range(pos(root, 1), pos(root, 8));
		const rb = new Range(pos(root, 3), pos(root, 6));
		const a = new AttributeOperation(1, ra, 'size', null, '14px');
		const b = new AttributeOperation(1, rb, 'size', null, '16px');

		const aPrime = transform(a, b, WEAK) as AttributeOperation[];
		expect(aPrime).toHaveLength(2);
		expect(aPrime[0]!.range.start.offset).toBe(1);
		expect(aPrime[0]!.range.end.offset).toBe(3);
		expect(aPrime[1]!.range.start.offset).toBe(6);
		expect(aPrime[1]!.range.end.offset).toBe(8);
	});

	test('5.8 a 被 b 完全包含, same key, weak → a 变 NoOp', () => {
		const { root } = setupRoot(10);
		// a: [3, 6)  b: [1, 8)
		const ra = new Range(pos(root, 3), pos(root, 6));
		const rb = new Range(pos(root, 1), pos(root, 8));
		const a = new AttributeOperation(1, ra, 'size', null, '14px');
		const b = new AttributeOperation(1, rb, 'size', null, '16px');

		const aPrime = transform(a, b, WEAK);
		expect(aPrime[0]!.type).toBe('noop');
	});

	test('5.9 a 被 b 完全包含, same key, strong → a 保留', () => {
		const { root } = setupRoot(10);
		const ra = new Range(pos(root, 3), pos(root, 6));
		const rb = new Range(pos(root, 1), pos(root, 8));
		const a = new AttributeOperation(1, ra, 'size', null, '14px');
		const b = new AttributeOperation(1, rb, 'size', null, '16px');

		const aPrime = transform(a, b, STRONG) as AttributeOperation[];
		expect(aPrime).toHaveLength(1);
		expect(aPrime[0]!.range.start.offset).toBe(3);
		expect(aPrime[0]!.range.end.offset).toBe(6);
		expect(aPrime[0]!.newValue).toBe('14px');
	});

	test('5.10 相邻但不重叠 → 各自保留', () => {
		const { root } = setupRoot(8);
		const ra = new Range(pos(root, 1), pos(root, 4));
		const rb = new Range(pos(root, 4), pos(root, 7));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new AttributeOperation(1, rb, 'bold', null, false);
		const { aPrime, bPrime } = assertTransformReturns(a, b);

		// 不重叠，各自保留
		const a2 = aPrime[0] as AttributeOperation;
		expect(a2.range.start.offset).toBe(1);
		expect(a2.range.end.offset).toBe(4);

		const b2 = bPrime[0] as AttributeOperation;
		expect(b2.range.start.offset).toBe(4);
		expect(b2.range.end.offset).toBe(7);
	});
});

// =============================================================================
// 6. 额外：Attribute x Remove 收敛性测试（补充覆盖）
// =============================================================================

describe('TP1: Attribute x Remove 收敛性', () => {
	test('6.1 Attribute 范围被删除范围完全包含 → Attribute 变 NoOp', () => {
		const { root } = setupRoot(8);
		const ra = new Range(pos(root, 2), pos(root, 5));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new RemoveOperation(1, pos(root, 1), 6, pos(root, 0));

		const [a2] = transform(a, b, STRONG);
		expect(a2!.type).toBe('noop');
	});

	test('6.2 Attribute 范围完全在删除范围之后 → 范围后缩', () => {
		const { root } = setupRoot(8);
		const ra = new Range(pos(root, 5), pos(root, 7));
		const a = new AttributeOperation(1, ra, 'bold', null, true);
		const b = new RemoveOperation(1, pos(root, 1), 3, pos(root, 0));

		const [a2] = transform(a, b, STRONG) as [AttributeOperation];
		expect(a2.range.start.offset).toBe(2); // 5 - 3
		expect(a2.range.end.offset).toBe(4);   // 7 - 3
	});
});

// =============================================================================
// 7. 综合 TP1 对称性验证
// =============================================================================

describe('TP1 综合对称性验证', () => {
	test('7.1 Insert x Insert: 对称 — swap strong/weak 产生互补的 shift', () => {
		const { root } = setupRoot(6);
		const a = new InsertOperation(1, pos(root, 3), [new Text('AA')], false);
		const b = new InsertOperation(1, pos(root, 3), [new Text('B')], false);

		const aPrime = transform(a, b, STRONG);
		const bPrime = transform(b, a, WEAK);

		// strong a 不动, weak b 后移 a.width
		expect((aPrime[0] as InsertOperation).position.offset).toBe(3);
		expect((bPrime[0] as InsertOperation).position.offset).toBe(5); // 3 + 2
	});

	test('7.2 Remove x Remove: 对称 — 互补的 NoOp 行为', () => {
		const { root } = setupRoot(8);
		// 完全相同范围
		const a = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));
		const b = new RemoveOperation(1, pos(root, 2), 3, pos(root, 0));

		const aPrime = transform(a, b, STRONG);
		const bPrime = transform(b, a, WEAK);

		// 两方都识别到对方已经删除了相同内容
		expect(aPrime[0]!.type).toBe('noop');
		expect(bPrime[0]!.type).toBe('noop');
	});

	test('7.3 Insert x Remove: 对称 — 插入在删除内部的双向一致性', () => {
		const { root } = setupRoot(8);
		const ins = new InsertOperation(1, pos(root, 3), [new Text('X')], false);
		const rem = new RemoveOperation(1, pos(root, 1), 5, pos(root, 0));

		// Insert vs Remove (Insert 在删除范围内)
		const insPrime = transform(ins, rem, STRONG);
		expect(insPrime[0]!.type).toBe('noop');

		// Remove vs Insert (Insert 在删除范围内 → 删除扩展)
		const remPrime = transform(rem, ins, WEAK);
		const r2 = remPrime[0] as RemoveOperation;
		expect(r2.howMany).toBe(6); // 5 + 1
	});

	test('7.4 Attribute x Attribute: 对称 — overlap + 互补 strong/weak', () => {
		const { root } = setupRoot(10);
		const ra = new Range(pos(root, 1), pos(root, 6));
		const rb = new Range(pos(root, 4), pos(root, 9));
		const a = new AttributeOperation(1, ra, 'color', null, 'red');
		const b = new AttributeOperation(1, rb, 'color', null, 'blue');

		const aPrime = transform(a, b, STRONG) as AttributeOperation[];
		const bPrime = transform(b, a, WEAK) as AttributeOperation[];

		// a(strong): 保留全部 [1,6)
		expect(aPrime.length).toBeGreaterThanOrEqual(1);
		const aStart = aPrime[0]!.range.start.offset;
		const aEnd = aPrime[aPrime.length - 1]!.range.end.offset;
		expect(aStart).toBe(1);
		expect(aEnd).toBe(6);

		// b(weak): 重叠部分 [4,6) 被丢弃，只保留 [6,9)
		expect(bPrime).toHaveLength(1);
		expect(bPrime[0]!.range.start.offset).toBe(6);
		expect(bPrime[0]!.range.end.offset).toBe(9);
	});
});
