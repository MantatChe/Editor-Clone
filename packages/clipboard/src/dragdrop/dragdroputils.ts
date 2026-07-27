// SPDX-License-Identifier: MIT

/** Reads sanitized HTML payload from a drag event, if present. */
export function readDropHtml(event: DragEvent): string | null {
	const html = event.dataTransfer?.getData('text/html')?.trim() ?? '';
	return html ? html : null;
}

/** Returns all image files from a drag event payload, preserving payload order. */
export function dropImageFiles(event: DragEvent): File[] {
	const files = event.dataTransfer?.files;
	if (!files) return [];
	const images: File[] = [];
	for (let index = 0; index < files.length; index++) {
		const file = files.item(index);
		if (file?.type.startsWith('image/')) images.push(file);
	}
	return images;
}

/** Returns the first image file from a drag event payload. */
export function firstDropImageFile(event: DragEvent): File | null {
	return dropImageFiles(event)[0] ?? null;
}

/** Enables dropping on the editable by cancelling the default dragover behavior. */
export function allowDrop(event: DragEvent): void {
	event.preventDefault();
	if (event.dataTransfer) {
		event.dataTransfer.dropEffect = event.dataTransfer.effectAllowed.includes('move') ? 'move' : 'copy';
	}
}
