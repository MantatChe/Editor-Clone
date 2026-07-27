// SPDX-License-Identifier: MIT

import { ModalView } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';

const SHORTCUTS = [
	['Alt+0', 'Open keyboard shortcut help'],
	['Alt+F10', 'Focus the editor toolbar'],
	['Tab / Shift+Tab', 'Move between interactive controls'],
	['Arrow keys', 'Move within toolbars and menus'],
	['Escape', 'Close the current dialog or contextual toolbar'],
] as const;

/** Accessible modal reference for the editor's core keyboard interactions. */
export default class AccessibilityHelpView extends ModalView {
	constructor(locale?: Locale) {
		super({ title: 'Keyboard shortcuts', label: 'Keyboard shortcuts', locale });
	}

	override render(): void {
		if (this.isRendered) return;
		super.render();
		const element = this.element;
		if (!element) return;
		element.dataset.editorCloneAccessibilityHelp = 'true';

		const heading = element.ownerDocument.createElement('h2');
		heading.textContent = 'Keyboard shortcuts';
		heading.style.margin = '0 0 0.75rem';
		heading.style.fontSize = '1.125rem';
		element.appendChild(heading);

		const description = element.ownerDocument.createElement('p');
		description.textContent = 'Use these shortcuts while focus is in the editor.';
		description.style.margin = '0 0 0.75rem';
		element.appendChild(description);

		const list = element.ownerDocument.createElement('dl');
		list.style.display = 'grid';
		list.style.gridTemplateColumns = 'max-content minmax(12rem, 1fr)';
		list.style.gap = '0.5rem 1rem';
		list.style.margin = '0 0 1rem';
		for (const [shortcut, action] of SHORTCUTS) {
			const term = element.ownerDocument.createElement('dt');
			const key = element.ownerDocument.createElement('kbd');
			key.textContent = shortcut;
			term.appendChild(key);
			const detail = element.ownerDocument.createElement('dd');
			detail.textContent = action;
			detail.style.margin = '0';
			list.append(term, detail);
		}
		element.appendChild(list);

		const close = element.ownerDocument.createElement('button');
		close.type = 'button';
		close.textContent = 'Close';
		close.addEventListener('click', () => this.close());
		element.appendChild(close);
	}
}
