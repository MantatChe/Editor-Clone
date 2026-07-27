// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import LinkDialogView from '../../link/src/linkdialogview.js';
import type { NormalizedLinkManualDecorator } from '../../link/src/decorators/linkdecoratorconfig.js';
import ImageInsertUrlDialogView from '../../image/src/insertviaurl/imageinserturldialogview.js';
import ImageAltDialogView from '../../image/src/alt/imagealtdialogview.js';
import MediaEmbedDialogView from '../../media-embed/src/mediaembeddialogview.js';
import AudioEmbedDialogView from '../../media-embed/src/audio/audioembeddialogview.js';
import HtmlEmbedDialogView from '../../html-embed/src/htmlembeddialogview.js';
import MathDialogView from '../../math/src/mathdialogview.js';

const MANUAL_DECORATOR: NormalizedLinkManualDecorator = {
	id: 'openInNewTab',
	mode: 'manual',
	label: 'Open in new tab',
	attributes: { target: '_blank', rel: 'noopener noreferrer' },
	defaultValue: false,
	modelAttribute: 'linkDecoratorOpenInNewTab',
};

describe('reverse row 26984 / tinymce#4430 dialog label associations', () => {
	it('associates every dialog label with the exact control it describes', () => {
		const dialogs: Array<[string, DialogUnderTest]> = [
			['link dialog', new LinkDialogView(undefined, [MANUAL_DECORATOR], { queryParameters: true })],
			['insert image URL dialog', new ImageInsertUrlDialogView(undefined)],
			['image alt dialog', new ImageAltDialogView(undefined)],
			['media embed dialog', new MediaEmbedDialogView(undefined)],
			['audio embed dialog', new AudioEmbedDialogView(undefined)],
			['HTML embed dialog', new HtmlEmbedDialogView(undefined)],
			['math dialog', new MathDialogView(undefined)],
		];

		for (const [name, dialog] of dialogs) {
			dialog.render();
			document.body.appendChild(dialog.element!);
			try {
				expectAssociatedLabels(name, dialog.element!);
			} finally {
				dialog.destroy();
			}
		}
	});
});

function expectAssociatedLabels(name: string, root: HTMLElement): void {
	const labels = [...root.querySelectorAll('label')];
	expect(labels.length, `${name} should expose testable labels`).toBeGreaterThan(0);
	for (const label of labels) {
		const text = label.textContent?.trim() || '<empty label>';
		expect(label.htmlFor, `${name}: ${text}`).not.toBe('');
		const control = document.getElementById(label.htmlFor);
		expect(control, `${name}: ${text} target #${label.htmlFor}`).not.toBeNull();
		expect(label.control, `${name}: ${text} control`).toBe(control);
	}
}

interface DialogUnderTest {
	element: HTMLElement | null;
	render(): void;
	destroy(): void;
}
