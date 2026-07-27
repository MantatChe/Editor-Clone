// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';
import { exportBuilderConfig, generateTypescriptConfig } from '../src/index.js';
import { resolveBuilderConfig } from '@editor-clone/builder-resolver';

describe('P23-S05 builder config export', () => {
	test('emits deterministic TypeScript imports, plugins, toolbar and feature ids', () => {
		const resolution = resolveBuilderConfig(['bold', 'table', 'link']);
		const code = generateTypescriptConfig(resolution.config);
		expect(code).toContain("import { Bold } from '@editor-clone/basic-styles';");
		expect(code).toContain("import { Link } from '@editor-clone/link';");
		expect(code).toContain("import { Table } from '@editor-clone/table';");
		expect(code).toContain('plugins: [Bold, Link, Paragraph, Table, Typing, Undo]');
		expect(code).toContain('"insertTable"');
	});

	test('exports install command, JSON, CSS imports and share state together', () => {
		const exported = exportBuilderConfig({ selected: ['image-resize', 'simple-upload'], preset: 'minimal' });
		expect(exported.installCommand).toContain('@editor-clone/image-resize');
		expect(exported.json).toContain('simple-upload');
		expect(exported.typescript).toContain('editorBuildConfig');
		expect(decodeURIComponent(exported.shareState)).toContain('simple-upload');
	});
});
