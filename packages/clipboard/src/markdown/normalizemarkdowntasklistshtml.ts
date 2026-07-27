// SPDX-License-Identifier: MIT

/** Maps marked GFM task list HTML to todo-list markup for P3 upcast. */
export function normalizeMarkdownTaskListsHtml(html: string): string {
	if (!html || typeof globalThis.DOMParser !== 'function') return html;

	const document = new globalThis.DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
	const root = document.body.firstElementChild;
	if (!root) return html;

	for (const list of root.querySelectorAll('ul')) {
		if (!isGfmTaskList(list)) continue;
		list.classList.add('todo-list');
		for (const item of list.querySelectorAll(':scope > li')) {
			normalizeTaskListItem(item);
		}
	}

	return root.innerHTML.trim();
}

function isGfmTaskList(list: Element): boolean {
	const items = list.querySelectorAll(':scope > li');
	if (items.length === 0) return false;
	return [...items].every(item => item.querySelector(':scope > input[type="checkbox"]'));
}

function normalizeTaskListItem(item: Element): void {
	const input = item.querySelector(':scope > input[type="checkbox"]');
	if (!input) return;

	const label = item.ownerDocument.createElement('label');
	const normalizedInput = item.ownerDocument.createElement('input');
	normalizedInput.setAttribute('type', 'checkbox');
	normalizedInput.setAttribute('disabled', 'disabled');
	if (input.hasAttribute('checked')) normalizedInput.setAttribute('checked', 'checked');

	label.append(normalizedInput);
	while (input.nextSibling) {
		label.append(input.nextSibling);
	}

	input.remove();
	item.prepend(label);
}
