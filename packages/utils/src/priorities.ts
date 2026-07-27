// SPDX-License-Identifier: MIT

export const priorities = {
	highest: 'highest',
	high: 'high',
	normal: 'normal',
	low: 'low',
	lowest: 'lowest',
} as const;

export type PriorityString = (typeof priorities)[keyof typeof priorities];
export type Priority = PriorityString | number;

export const priorityWeights: Readonly<Record<PriorityString, number>> = {
	highest: 1_000_000,
	high: 1_000,
	normal: 0,
	low: -1_000,
	lowest: -1_000_000,
};

export function priorityWeight(priority: Priority = priorities.normal): number {
	if (typeof priority === 'number') return priority;
	return priorityWeights[priority];
}
