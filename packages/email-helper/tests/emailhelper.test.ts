// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import {
	EMAIL_HELPER_COMMAND,
	EmailHelperEditing,
	createEmailEditorConfig,
	inlineEmailStyles,
	sanitizeEmailToolbarItems,
} from '../src/index.js';
import { EmailHelper, Paragraph, Table, TestEditor, UnsupportedCommandPlugin } from './_helpers.js';

describe('EmailHelper config helpers', () => {
	it('sanitizes toolbar items without leaving duplicate separators', () => {
		expect(
			sanitizeEmailToolbarItems([
				'undo',
				'|',
				'sourceEditing',
				'|',
				'htmlEmbed',
				'insertTable',
				'|',
				'insertMediaEmbed',
			]),
		).toEqual(['undo', '|', 'insertTable']);
	});

	it('creates an email preset that disables incompatible editing paths', () => {
		const config = createEmailEditorConfig({ toolbarItems: ['bold', 'sourceEditing', 'emailHelper'] });

		expect(config.toolbar.items).toEqual(['bold', 'emailHelper']);
		expect(config.sourceEditing).toEqual({ enabled: false });
		expect(config.enhancedSourceEditing).toEqual({ enabled: false });
		expect(config.emailHelper).toMatchObject({
			exportInlineStyles: true,
			stripEditorClasses: true,
			disableUnsupportedCommands: true,
			applyOnInit: true,
			tableWidth: '100%',
		});
	});
});

describe('inlineEmailStyles', () => {
	it('adds table and cell inline styles while preserving table shape', () => {
		const html =
			'<table class="editor-layout-table editor-table-plain-output" role="presentation"><tr><td><p>A</p></td><th style="color:red"><p>B</p></th></tr></table>';

		expect(inlineEmailStyles(html)).toBe(
			'<table class="editor-layout-table editor-table-plain-output" role="presentation" style="border-collapse:collapse;border-spacing:0"><tr><td style="padding:0;vertical-align:top"><p>A</p></td><th style="color:red;padding:0;vertical-align:top"><p>B</p></th></tr></table>',
		);
	});

	it('strips table auto margins that email clients handle inconsistently', () => {
		const html =
			'<table class="editor-layout-table editor-table-plain-output" role="presentation" style="width:100%;margin-left:auto;margin-right:auto"><tr><td><p>A</p></td></tr></table>';

		expect(inlineEmailStyles(html)).toBe(
			'<table class="editor-layout-table editor-table-plain-output" role="presentation" style="width:100%;border-collapse:collapse;border-spacing:0"><tr><td style="padding:0;vertical-align:top"><p>A</p></td></tr></table>',
		);
	});

	it('can strip editor-owned classes after applying equivalent inline styles', () => {
		const html = '<table class="editor-layout-table custom"><tr><td class="editor-table-cell x">A</td></tr></table>';

		expect(inlineEmailStyles(html, { stripEditorClasses: true })).toBe(
			'<table class="custom" style="border-collapse:collapse;border-spacing:0"><tr><td class="x" style="padding:0;vertical-align:top">A</td></tr></table>',
		);
	});

	it('leaves ordinary editor tables untouched until the email baseline marks them', () => {
		expect(inlineEmailStyles('<table><tr><td><p>A</p></td></tr></table>')).toBe(
			'<table><tr><td><p>A</p></td></tr></table>',
		);
	});
});

describe('EmailHelper plugin', () => {
	it('applies layout/plain-output table baseline and reports touched tables', async () => {
		const onApply = vi.fn();
		const editor = await TestEditor.create({ emailHelper: { onApply } });
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');

		const report = editor.execute(EMAIL_HELPER_COMMAND);

		expect(report).toEqual({ tables: 1, plainOutputTables: 1, layoutTables: 1, widthTables: 1 });
		expect(onApply).toHaveBeenCalledWith(report);
		expect(editor.getData()).toBe(
			'<table style="width:100%;border-collapse:collapse;border-spacing:0" class="editor-layout-table editor-table-plain-output" role="presentation" aria-label="Plain output table"><tr><td style="padding:0;vertical-align:top"><p>A</p></td><td style="padding:0;vertical-align:top"><p>B</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('returns stripped final email html without mutating editor data', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		editor.execute(EMAIL_HELPER_COMMAND);

		const helper = editor.plugins.get('EmailHelperEditing') as EmailHelperEditing;
		expect(helper.getEmailHtml()).toBe(
			'<table style="width:100%;border-collapse:collapse;border-spacing:0" role="presentation" aria-label="Plain output table"><tr><td style="padding:0;vertical-align:top"><p>A</p></td></tr></table>',
		);
		expect(editor.getData()).toContain('class="editor-layout-table editor-table-plain-output"');
		await editor.destroy();
	});

	it('row 14379 / reference-editor#16239: exported email HTML carries inline table styles without editor classes', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>Mail</p></td></tr></table>');
		editor.execute(EMAIL_HELPER_COMMAND);

		const helper = editor.plugins.get('EmailHelperEditing') as EmailHelperEditing;
		const emailHtml = helper.getEmailHtml();

		expect(emailHtml).toContain('style="width:100%;border-collapse:collapse;border-spacing:0"');
		expect(emailHtml).toContain('<td style="padding:0;vertical-align:top">');
		expect(emailHtml).not.toContain('class="editor-');
		await editor.destroy();
	});

	it('auto-applies the baseline when using the email preset', async () => {
		const editor = await TestEditor.create({
			...createEmailEditorConfig(),
			initialData: '<table><tr><td><p>A</p></td></tr></table>',
		});

		expect(editor.getData()).toContain('role="presentation"');
		expect(editor.getData()).not.toContain('class="editor-layout-table');
		await editor.destroy();
	});

	it('disables unsupported commands when configured', async () => {
		const editor = await TestEditor.create({ emailHelper: { disableUnsupportedCommands: true } }, [
			UnsupportedCommandPlugin,
			Paragraph,
			Table,
			EmailHelper,
		]);

		expect(editor.commands.get('sourceEditing')?.isEnabled).toBe(false);
		expect(editor.commands.get('htmlEmbed')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('registers a toolbar button that executes the command', async () => {
		const editor = await TestEditor.create();
		const button = editor.ui.componentFactory.create('emailHelper');
		button.render();

		expect(button.element?.getAttribute('aria-label')).toBe('Email helper');
		expect(button.element?.querySelector('svg')).not.toBeNull();
		await editor.destroy();
	});
});
