// SPDX-License-Identifier: MIT

import { debug } from '@editor-clone/engine';

function formatData(data: Record<string, unknown>): string {
	try {
		return JSON.stringify(data, null, 0);
	} catch {
		return String(data);
	}
}

export function mountProbePanel(): void {
	const panel = document.createElement('section');
	panel.id = 'probe-panel';
	panel.innerHTML = `
		<h2 style="font-size:1rem;margin:1.5rem 0 0.5rem">Input probes</h2>
		<p style="margin:0 0 0.5rem;font-size:0.875rem;color:#444">
			Logs selection sync on every <code>beforeinput</code>. Enabled via
			<code>?probes=1</code> or <code>localStorage['editor-clone:input-probes']=1</code>.
		</p>
		<div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.5rem">
			<button type="button" id="probe-enable">Enable</button>
			<button type="button" id="probe-disable">Disable</button>
			<button type="button" id="probe-clear">Clear</button>
		</div>
		<pre id="probe-log" style="
			margin:0;
			padding:0.75rem;
			max-height:18rem;
			overflow:auto;
			font-size:11px;
			line-height:1.35;
			background:#111;
			color:#d8ffe8;
			border-radius:6px;
			white-space:pre-wrap;
			word-break:break-word;
		"></pre>
	`;

	document.body.appendChild(panel);

	const logEl = panel.querySelector('#probe-log') as HTMLPreElement;
	const lines: string[] = [];

	const render = (): void => {
		logEl.textContent = lines.length ? lines.join('\n') : '(no probes yet — type spaces in the editor)';
		logEl.scrollTop = logEl.scrollHeight;
	};

	const append = (entry: debug.InputProbeEntry): void => {
		lines.push(`#${entry.seq} ${entry.tag} ${formatData(entry.data)}`);
		if (lines.length > 120) {
			lines.splice(0, lines.length - 120);
		}
		render();
	};

	for (const entry of debug.getInputProbeBuffer()) {
		append(entry);
	}

	debug.onInputProbe(append);

	panel.querySelector('#probe-enable')?.addEventListener('click', () => {
		debug.enableInputProbes(true);
		render();
	});
	panel.querySelector('#probe-disable')?.addEventListener('click', () => {
		debug.disableInputProbes(true);
	});
	panel.querySelector('#probe-clear')?.addEventListener('click', () => {
		debug.clearInputProbes();
		lines.length = 0;
		render();
	});

	render();
}

export function maybeEnableProbesFromUrl(): void {
	const params = new URLSearchParams(globalThis.location?.search ?? '');
	if (params.get('probes') === '1' || debug.isInputProbesEnabled()) {
		debug.enableInputProbes(true);
	}
}
