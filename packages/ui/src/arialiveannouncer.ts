// SPDX-License-Identifier: MIT

export type AriaLivePriority = 'polite' | 'assertive';

/**
 * Owns visually hidden live regions for WCAG 4.1.3 status messages.
 *
 * Clearing before the queued write makes repeated identical outcomes
 * announce reliably without moving focus.
 */
export default class AriaLiveAnnouncer {
	private _host: HTMLElement | null = null;
	private readonly _regions = new Map<AriaLivePriority, HTMLElement>();
	private readonly _sequence = new Map<AriaLivePriority, number>();

	attach(host: HTMLElement): void {
		if (this._host === host && this._regions.size === 2) return;
		this.destroy();
		this._host = host;
		for (const priority of ['polite', 'assertive'] as const) {
			const region = document.createElement('div');
			region.className = `ck ck-aria-live ck-aria-live--${priority}`;
			region.setAttribute('data-editor-clone-command-status', priority);
			region.setAttribute('aria-live', priority);
			region.setAttribute('aria-atomic', 'true');
			region.setAttribute('role', priority === 'assertive' ? 'alert' : 'status');
			Object.assign(region.style, {
				border: '0',
				clip: 'rect(0 0 0 0)',
				clipPath: 'inset(50%)',
				height: '1px',
				margin: '-1px',
				overflow: 'hidden',
				padding: '0',
				position: 'absolute',
				whiteSpace: 'nowrap',
				width: '1px',
			});
			host.appendChild(region);
			this._regions.set(priority, region);
			this._sequence.set(priority, 0);
		}
	}

	announce(message: string, priority: AriaLivePriority = 'polite'): void {
		const region = this._regions.get(priority);
		const text = message.trim();
		if (!region || !text) return;
		const sequence = (this._sequence.get(priority) ?? 0) + 1;
		this._sequence.set(priority, sequence);
		region.textContent = '';
		queueMicrotask(() => {
			if (this._sequence.get(priority) !== sequence || !region.isConnected) return;
			region.textContent = text;
		});
	}

	clear(priority?: AriaLivePriority): void {
		const priorities = priority ? [priority] : (['polite', 'assertive'] as const);
		for (const item of priorities) {
			this._sequence.set(item, (this._sequence.get(item) ?? 0) + 1);
			const region = this._regions.get(item);
			if (region) region.textContent = '';
		}
	}

	destroy(): void {
		this.clear();
		for (const region of this._regions.values()) region.remove();
		this._regions.clear();
		this._sequence.clear();
		this._host = null;
	}
}
