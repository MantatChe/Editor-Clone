// SPDX-License-Identifier: MIT

export function mix<T extends abstract new (...args: never[]) => object>(Base: T, mixin: object): T {
	const descriptors = Object.getOwnPropertyDescriptors(mixin);
	for (const key of Object.keys(descriptors)) {
		if (key in Base.prototype) continue;
		Object.defineProperty(Base.prototype, key, descriptors[key]!);
	}
	return Base;
}
