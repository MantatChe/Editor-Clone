// SPDX-License-Identifier: MIT
// Shared starting HTML for virtual-user fuzz — long text, widget, no table (insert-table quota creates it).

/** Two long paragraphs + horizontal line + page-break widgets + trailing block. */
export const VIRTUAL_USER_START_HTML = [
	'<p>Monkey alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau</p>',
	'<p>Second block upsilon phi chi psi omega quick brown fox jumps over lazy dog typing fuzz editor line break word</p>',
	'<hr>',
	'<div class="page-break" data-editor-clone-page-break="true"></div>',
	'<p>Trailing block after page break for caret and cross-block selection probes</p>',
].join('');

/** Shorter seed for deterministic oracle specs. */
export const VIRTUAL_USER_SHORT_HTML = '<p>Hello world</p>';

/** User-flow fuzz: two blocks with moderate length. */
export const USER_FLOW_START_HTML =
	'<p>Seed text alpha beta gamma delta</p><p>Second block epsilon zeta eta theta iota</p>';
