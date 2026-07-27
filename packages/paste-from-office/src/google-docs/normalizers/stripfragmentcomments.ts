// SPDX-License-Identifier: MIT

/** Removes Google Docs/Sheets clipboard comments from pasted HTML. */
export function stripFragmentComments(html: string): string {
	return html.replace(/<!--[\s\S]*?-->/g, '');
}
