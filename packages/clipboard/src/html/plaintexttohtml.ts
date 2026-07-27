// SPDX-License-Identifier: MIT

/** Converts a plain-text clipboard payload into paragraph HTML for insertion. */
export function plainTextToHtml(text: string): string {
	return text
		.replace(/\r\n/g, '\n')
		.replace(/\r/g, '\n')
		.split('\n')
		.map(line => `<p>${escapePlainTextForHtml(line)}</p>`)
		.join('');
}

function escapePlainTextForHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
