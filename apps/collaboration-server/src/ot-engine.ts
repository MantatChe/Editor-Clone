// SPDX-License-Identifier: MIT
// 服务端OT Transform引擎 -- 基于字符级操作的简化OT

import type { OpEntry } from './types.js';

/**
 * 对一个文档字符串应用操作序列。
 * 这是服务器的真实状态管理 -- 每个操作都会修改文档内容。
 */
export function applyOps(content: string, ops: OpEntry[]): string {
	let result = content;
	// 操作需要按位置从后往前应用，避免偏移量错乱
	// 但由于每个op是独立的绝对位置，我们按顺序逐个应用并调整
	let offset = 0;
	for (const op of ops) {
		const adjustedPos = op.pos + offset;
		if (op.kind === 'insert' && op.text != null) {
			result = result.slice(0, adjustedPos) + op.text + result.slice(adjustedPos);
			offset += op.text.length;
		} else if (op.kind === 'delete' && op.count != null) {
			const deleteEnd = Math.min(adjustedPos + op.count, result.length);
			result = result.slice(0, adjustedPos) + result.slice(deleteEnd);
			offset -= (deleteEnd - adjustedPos);
		}
		// retain不修改内容
	}
	return result;
}

/**
 * OT Transform: 给定两个并发操作A和B（基于同一版本），
 * 返回 [A', B'] 使得 apply(apply(S, A), B') === apply(apply(S, B), A')
 *
 * 简化实现：只处理insert和delete的组合。
 */
export function transformOps(opsA: OpEntry[], opsB: OpEntry[]): [OpEntry[], OpEntry[]] {
	// 对每对操作做pairwise transform
	let transformedA = [...opsA.map(op => ({ ...op }))];
	let transformedB = [...opsB.map(op => ({ ...op }))];

	for (let i = 0; i < transformedA.length; i++) {
		for (let j = 0; j < transformedB.length; j++) {
			const [a, b] = transformPair(transformedA[i]!, transformedB[j]!);
			transformedA[i] = a;
			transformedB[j] = b;
		}
	}

	return [transformedA, transformedB];
}

/**
 * Transform一对操作。返回 [A', B']。
 * A' 是 A 在 B 已应用之后的版本。
 * B' 是 B 在 A 已应用之后的版本。
 */
function transformPair(a: OpEntry, b: OpEntry): [OpEntry, OpEntry] {
	const aPrime = { ...a };
	const bPrime = { ...b };

	if (a.kind === 'insert' && b.kind === 'insert') {
		// 两个insert：位置小的先插入，后面的位置+偏移
		const aLen = a.text?.length ?? 0;
		const bLen = b.text?.length ?? 0;
		if (a.pos <= b.pos) {
			bPrime.pos = b.pos + aLen;
		} else {
			aPrime.pos = a.pos + bLen;
		}
	} else if (a.kind === 'insert' && b.kind === 'delete') {
		const bCount = b.count ?? 0;
		if (a.pos <= b.pos) {
			// insert在delete之前：delete位置后移
			bPrime.pos = b.pos + (a.text?.length ?? 0);
		} else if (a.pos >= b.pos + bCount) {
			// insert在delete之后：insert位置前移
			aPrime.pos = a.pos - bCount;
		} else {
			// insert在delete范围内：insert移到delete起始位置
			aPrime.pos = b.pos;
			// delete拆分：删除insert之前的部分 + insert文本长度之后的部分
			bPrime.count = bCount + (a.text?.length ?? 0);
		}
	} else if (a.kind === 'delete' && b.kind === 'insert') {
		const aCount = a.count ?? 0;
		if (b.pos <= a.pos) {
			// insert在delete之前
			aPrime.pos = a.pos + (b.text?.length ?? 0);
		} else if (b.pos >= a.pos + aCount) {
			// insert在delete之后
			bPrime.pos = b.pos - aCount;
		} else {
			bPrime.pos = a.pos;
			aPrime.count = aCount + (b.text?.length ?? 0);
		}
	} else if (a.kind === 'delete' && b.kind === 'delete') {
		const aCount = a.count ?? 0;
		const bCount = b.count ?? 0;
		const aEnd = a.pos + aCount;
		const bEnd = b.pos + bCount;

		if (aEnd <= b.pos) {
			// A在B之前：B位置前移
			bPrime.pos = b.pos - aCount;
		} else if (bEnd <= a.pos) {
			// B在A之前：A位置前移
			aPrime.pos = a.pos - bCount;
		} else {
			// 重叠：计算非重叠部分
			const overlapStart = Math.max(a.pos, b.pos);
			const overlapEnd = Math.min(aEnd, bEnd);
			const overlap = Math.max(0, overlapEnd - overlapStart);

			aPrime.pos = Math.min(a.pos, b.pos);
			aPrime.count = aCount - overlap;
			bPrime.pos = Math.min(a.pos, b.pos);
			bPrime.count = bCount - overlap;
		}
	}

	return [aPrime, bPrime];
}
