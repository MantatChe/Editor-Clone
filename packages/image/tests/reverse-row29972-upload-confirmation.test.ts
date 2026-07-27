// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type {
	ImageUploadAdapterFactory,
	ImageUploadConfirmationContext,
	ImageUploadConfirmationProvider,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 29972 / tinymce#12024 upload preview confirmation', () => {
	it('does not create a placeholder or contact the adapter until an asynchronous preview confirmation accepts', async () => {
		let resolveConfirmation: ((accepted: boolean) => void) | undefined;
		const confirm = vi.fn(
			(_context: ImageUploadConfirmationContext) =>
				new Promise<boolean>(resolve => {
					resolveConfirmation = resolve;
				}),
		) satisfies ImageUploadConfirmationProvider;
		const upload = vi.fn(async () => ({ src: '/uploads/confirmed.png', alt: 'confirmed' }));
		const adapter = vi.fn(() => ({ upload })) satisfies ImageUploadAdapterFactory;
		const editor = await TestEditor.create({ image: { upload: { adapter, confirm } } });
		editor.setData('<p>Before</p>');
		const file = new File(['png'], 'preview.png', { type: 'image/png' });

		const pending = editor.execute('uploadImage', {
			file,
			previewSrc: PNG,
			alt: 'pending alt',
			inline: false,
		}) as Promise<{ readonly src: string } | null>;
		await Promise.resolve();

		expect(confirm).toHaveBeenCalledTimes(1);
		const context = confirm.mock.calls[0]![0];
		expect(context.file).toBe(file);
		expect(context.previewSrc).toBe(PNG);
		expect(context.alt).toBe('pending alt');
		expect(context.inline).toBe(false);
		expect(context.signal.aborted).toBe(false);
		expect(adapter).not.toHaveBeenCalled();
		expect(upload).not.toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Before</p>');

		resolveConfirmation?.(true);
		await expect(pending).resolves.toMatchObject({ src: '/uploads/confirmed.png' });
		expect(adapter).toHaveBeenCalledTimes(1);
		expect(upload).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('/uploads/confirmed.png');
		await editor.destroy();
	});

	it('leaves data untouched and emits a cancellation event when preview confirmation declines', async () => {
		const confirm = vi.fn(async () => false) satisfies ImageUploadConfirmationProvider;
		const adapter = vi.fn(() => ({
			async upload() {
				return { src: '/uploads/must-not-run.png' };
			},
		})) satisfies ImageUploadAdapterFactory;
		const editor = await TestEditor.create({ image: { upload: { adapter, confirm } } });
		editor.setData('<p>Keep me</p>');
		const cancelled: unknown[] = [];
		editor.on('imageUpload:cancelled', (_event, payload) => cancelled.push(payload));
		const file = new File(['png'], 'declined.png', { type: 'image/png' });

		await expect(editor.execute('uploadImage', { file, previewSrc: PNG })).resolves.toBeNull();

		expect(adapter).not.toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Keep me</p>');
		expect(cancelled).toEqual([
			expect.objectContaining({
				file,
				reason: 'confirmation-declined',
			}),
		]);
		await editor.destroy();
	});

	it('contains confirmation failures without inserting or uploading and exposes actionable error evidence', async () => {
		const confirm = vi.fn(async () => {
			throw new Error('preview service unavailable');
		}) satisfies ImageUploadConfirmationProvider;
		const adapter = vi.fn(() => ({
			async upload() {
				return { src: '/uploads/must-not-run.png' };
			},
		})) satisfies ImageUploadAdapterFactory;
		const editor = await TestEditor.create({ image: { upload: { adapter, confirm } } });
		const failures: Array<{ readonly message?: string; readonly reason?: string }> = [];
		editor.on('imageUpload:confirmationFailed', (_event, payload) => {
			failures.push(payload as (typeof failures)[number]);
		});
		const file = new File(['png'], 'failure.png', { type: 'image/png' });

		await expect(editor.execute('uploadImage', { file, previewSrc: PNG })).resolves.toBeNull();

		expect(adapter).not.toHaveBeenCalled();
		expect(editor.getData()).toBe('<p></p>');
		expect(failures).toEqual([
			expect.objectContaining({
				reason: 'confirmation-error',
				message: 'preview service unavailable',
			}),
		]);
		await editor.destroy();
	});

	it('allows the preview decision to amend alt text and image mode before insertion', async () => {
		const confirm = vi.fn(async () => ({
			accepted: true,
			alt: 'approved alternative text',
			inline: true,
		})) satisfies ImageUploadConfirmationProvider;
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				return { src: '/uploads/approved-inline.png' };
			},
		});
		const editor = await TestEditor.create({ image: { upload: { adapter, confirm } } });

		await editor.execute('uploadImage', {
			file: new File(['png'], 'approved.png', { type: 'image/png' }),
			previewSrc: PNG,
			alt: 'draft text',
			inline: false,
		});

		expect(editor.getData()).toBe(
			'<p><img src="/uploads/approved-inline.png" alt="approved alternative text"></p>',
		);
		await editor.destroy();
	});

	it('supports aborting an outstanding confirmation without waiting for a non-cooperative provider', async () => {
		let context: ImageUploadConfirmationContext | undefined;
		const confirm = vi.fn(
			(received: ImageUploadConfirmationContext) => {
				context = received;
				return new Promise<boolean>(() => undefined);
			},
		) satisfies ImageUploadConfirmationProvider;
		const adapter = vi.fn(() => ({
			async upload() {
				return { src: '/uploads/must-not-run.png' };
			},
		})) satisfies ImageUploadAdapterFactory;
		const editor = await TestEditor.create({ image: { upload: { adapter, confirm } } });
		const cancelled: Array<{ readonly file?: File; readonly reason?: string }> = [];
		editor.on('imageUpload:cancelled', (_event, payload) => {
			cancelled.push(payload as (typeof cancelled)[number]);
		});
		const file = new File(['png'], 'abort.png', { type: 'image/png' });

		const pending = editor.execute('uploadImage', { file, previewSrc: PNG }) as Promise<null>;
		await Promise.resolve();
		expect(context).toBeDefined();
		expect(editor.execute('abortImageUpload', { uploadId: context!.uploadId })).toBe(true);
		await expect(pending).resolves.toBeNull();

		expect(context!.signal.aborted).toBe(true);
		expect(adapter).not.toHaveBeenCalled();
		expect(editor.getData()).toBe('<p></p>');
		expect(cancelled).toEqual([expect.objectContaining({ file, reason: 'aborted' })]);
		await editor.destroy();
	});
});
