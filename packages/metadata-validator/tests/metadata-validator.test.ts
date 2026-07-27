// SPDX-License-Identifier: MIT

import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { validateMetadataFile } from '../src/index.js';

describe('metadata validator', () => {
	it('row 10657 / reference-editor#10653: validates plugin class exports and UI component registrations', async () => {
		const root = await mkdtemp(join(tmpdir(), 'editor-metadata-'));
		await writeFile(
			join(root, 'plugin.ts'),
			[
				'export default class GoodPlugin {',
				'  init() {',
				"    this.editor.ui.componentFactory.add('goodButton', () => ({}));",
				'  }',
				'}',
			].join('\n'),
		);
		await writeFile(
			join(root, 'reference-editor-metadata.json'),
			JSON.stringify({
				plugins: [
					{ className: 'GoodPlugin', path: './plugin.ts', uiComponents: ['goodButton'] },
					{ className: 'MissingPlugin', path: './plugin.ts', uiComponents: ['missingButton'] },
				],
			}),
		);

		const result = await validateMetadataFile(join(root, 'reference-editor-metadata.json'), { packageRoot: root });

		expect(result.ok).toBe(false);
		expect(result.issues.map(issue => issue.code)).toEqual([
			'metadata-plugin-classname-not-exported',
			'metadata-ui-component-not-registered',
		]);
	});
});
