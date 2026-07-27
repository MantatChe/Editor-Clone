// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { IMAGE_INLINE } from '../src/constants.js';
import { Image } from '../src/index.js';
import ImageOptimizer from '../src/optimizer/imageoptimizer.js';
import ImageOptimizerEditing from '../src/optimizer/imageoptimizerediting.js';
import type { ImageOptimizerContext, ImageOptimizerFactory } from '../src/optimizer/imageoptimizertypes.js';
import { flushCommandRefresh, TestEditor } from './_helpers.js';

const SRC = 'https://example.com/images/probe.png';
const OPTIMIZED_SRC = 'https://example.com/images/probe-optimized.png';

function createProbeFactory(): ImageOptimizerFactory {
	return (_context: ImageOptimizerContext) => ({
		crop: async () => ({ src: OPTIMIZED_SRC }),
		rotate: async () => ({ src: OPTIMIZED_SRC }),
		flip: async () => ({ src: OPTIMIZED_SRC }),
		mirror: async () => ({ src: OPTIMIZED_SRC }),
	});
}

const OPTIMIZER_PLUGINS = [Paragraph, Image, ImageOptimizer] as const;

describe('ImageOptimizer', () => {
	it('optimizeImage hook applies adapter result src on a selected block image', async () => {
		const editor = await TestEditor.create({ image: { optimizer: { adapter: createProbeFactory() } } }, [
			...OPTIMIZER_PLUGINS,
		]);
		editor.setData(`<figure class="image"><img src="${SRC}" alt="probe"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		const editing = editor.plugins.get('ImageOptimizerEditing') as ImageOptimizerEditing;
		const manager = editing.getManager();
		expect(manager).toBeTruthy();
		expect(await manager!.optimize('crop')).toBe(true);
		expect(editor.getData()).toContain(OPTIMIZED_SRC);
		await editor.destroy();
	});

	it('disables optimizeImage when no optimizer adapter is configured', async () => {
		const editor = await TestEditor.create({}, [...OPTIMIZER_PLUGINS]);
		editor.setData(`<figure class="image"><img src="${SRC}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(editor.commands.get('optimizeImage')?.isEnabled).toBe(false);
		await editor.destroy();
	});

	it('disables optimizeImage for inline images even when adapter is configured', async () => {
		const editor = await TestEditor.create({ image: { optimizer: { adapter: createProbeFactory() } } }, [
			...OPTIMIZER_PLUGINS,
		]);
		editor.setData(`<p>A<img src="${SRC}" alt="inline">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		await flushCommandRefresh();

		expect(editor.commands.get('optimizeImage')?.isEnabled).toBe(false);
		await editor.destroy();
	});
});
