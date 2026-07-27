// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Template, TemplateEditing, TemplateUI, readTemplateConfig } from '../src/index.js';

function editorWithTemplates(value: unknown) {
	return { config: { get: (key: string) => (key === 'template.templates' ? value : undefined) } };
}

describe('Template', () => {
	it('exports aggregate, editing and UI plugins', () => {
		expect(Template.pluginName).toBe('Template');
		expect(TemplateEditing.pluginName).toBe('TemplateEditing');
		expect(TemplateUI.pluginName).toBe('TemplateUI');
	});

	it('filters invalid template definitions while preserving optional metadata', () => {
		const templates = readTemplateConfig(editorWithTemplates([
			{ title: ' FAQ ', description: ' Common answers ', icon: ' faq ', data: '<h2>FAQ</h2>' },
			{ title: '', data: '<p>missing title</p>' },
			{ title: 'No data' },
			null,
		]));

		expect(templates).toEqual([
			{ title: 'FAQ', description: 'Common answers', icon: 'faq', data: '<h2>FAQ</h2>' },
		]);
	});

	it('returns an empty list when the configured value is not an array', () => {
		expect(readTemplateConfig(editorWithTemplates({ title: 'Not an array' }))).toEqual([]);
	});
});
