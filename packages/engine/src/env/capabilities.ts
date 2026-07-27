// SPDX-License-Identifier: MIT

/**
 * Runtime browser/engine detection and Input Events capability probes.
 *
 * Prefer feature detection over UA sniffing so the same code path works across
 * Chromium, Safari/WebKit, Firefox/Gecko, and embedded WebViews.
 */

export type BrowserEngine = 'blink' | 'webkit' | 'gecko' | 'unknown';

export function getBrowserEngine(): BrowserEngine {
	if (typeof navigator === 'undefined') return 'unknown';
	const ua = navigator.userAgent;
	if (/Chrome|Chromium|Edg\//.test(ua)) return 'blink';
	if (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'webkit';
	if (/Gecko\//.test(ua)) return 'gecko';
	return 'unknown';
}

/** Whether {@link InputEvent} is available (all modern desktop/mobile browsers). */
export function supportsInputEvent(): boolean {
	return typeof globalThis.InputEvent !== 'undefined';
}

/**
 * Whether `beforeinput` carries authoritative {@link InputEvent#getTargetRanges}.
 * When `false`, selection sync must rely on the live native selection only.
 */
export function supportsInputTargetRanges(): boolean {
	if (!supportsInputEvent()) return false;
	return typeof InputEvent.prototype.getTargetRanges === 'function';
}

export function isBlinkEngine(): boolean {
	return getBrowserEngine() === 'blink';
}

export function isWebKitEngine(): boolean {
	return getBrowserEngine() === 'webkit';
}

export function isGeckoEngine(): boolean {
	return getBrowserEngine() === 'gecko';
}
