// SPDX-License-Identifier: MIT

/**
 * Cross-browser caret restore by character offset inside a contenteditable root.
 *
 * Browsers reset or mis-draw the caret when `Text.data` / innerHTML changes
 * programmatically. Saving/restoring by character index (not node references)
 * is the standard fix discussed on Stack Overflow:
 * https://stackoverflow.com/questions/4576694/saving-and-restoring-caret-position-for-contenteditable-div
 */

export function restoreDomCaretAtCharOffset(root: HTMLElement, offset: number): boolean {
	const ownerDoc = root.ownerDocument as globalThis.Document | null;
	const win = ownerDoc?.defaultView ?? (typeof window !== 'undefined' ? window : null);
	const sel = win?.getSelection();
	if (!sel || !ownerDoc) return false;

	const point = domTextPointAtCharOffset(root, offset);
	if (!point) return false;

	try {
		if (typeof sel.setBaseAndExtent === 'function') {
			sel.setBaseAndExtent(point.node, point.offset, point.node, point.offset);
		} else {
			const range = ownerDoc.createRange();
			range.setStart(point.node, point.offset);
			range.collapse(true);
			sel.removeAllRanges();
			sel.addRange(range);
		}
		// Force layout so Blink/WebKit recompute the caret rect this frame.
		// Without this read the painted caret can stay on the previous slot
		// after a `Text.data` mutation even though Selection API has moved.
		try {
			if (sel.rangeCount > 0) {
				sel.getRangeAt(0).getBoundingClientRect();
			}
		} catch {
			/* detached ranges: ignore */
		}
		return true;
	} catch {
		return false;
	}
}

export function domTextPointAtCharOffset(
	root: HTMLElement,
	offset: number,
): { node: globalThis.Text; offset: number } | null {
	const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let remaining = Math.max(0, offset);
	let lastText: globalThis.Text | null = null;

	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const text = node as globalThis.Text;
		lastText = text;
		const len = text.data.length;
		if (remaining <= len) {
			return { node: text, offset: remaining };
		}
		remaining -= len;
	}

	if (lastText) {
		return { node: lastText, offset: lastText.data.length };
	}
	return null;
}
