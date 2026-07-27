// SPDX-License-Identifier: MIT

/** Shared compact toolbar button chrome for hand-built dialog triggers. */
export function applyCompactToolbarButtonStyles(button: HTMLButtonElement): void {
	Object.assign(button.style, {
		display: 'inline-flex',
		alignItems: 'center',
		justifyContent: 'center',
		boxSizing: 'border-box',
		width: '2rem',
		height: '2rem',
		padding: '0',
		margin: '0',
		border: '1px solid #ccced1',
		borderRadius: '2px',
		background: '#fff',
		color: '#222',
		font: 'inherit',
		fontSize: '14px',
		lineHeight: '1',
		cursor: 'pointer',
	});
}

/** Ensures inline SVG icons inside `.ck-button__icon` match {@link ButtonView} sizing. */
export function styleToolbarButtonIcon(button: HTMLElement): void {
	const iconHost = button.querySelector<HTMLElement>('.ck-button__icon');
	if (!iconHost) return;

	Object.assign(iconHost.style, {
		display: 'inline-flex',
		alignItems: 'center',
		justifyContent: 'center',
		width: '1.125rem',
		height: '1.125rem',
		fontSize: '1.125rem',
		lineHeight: '1',
		flex: '0 0 auto',
	});

	const svg = iconHost.querySelector('svg');
	if (!svg) return;

	svg.setAttribute('aria-hidden', 'true');
	svg.setAttribute('focusable', 'false');
	svg.setAttribute('width', '1em');
	svg.setAttribute('height', '1em');
	Object.assign((svg as SVGSVGElement).style, {
		display: 'block',
		width: '1em',
		height: '1em',
		overflow: 'visible',
	});
}

export function createVisuallyHiddenButtonLabel(text: string): string {
	return `<span class="ck ck-button__label" aria-hidden="true" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0">${text}</span>`;
}
