// SPDX-License-Identifier: MIT

/**
 * Inputs used to discover the CSP nonce that belongs to the editor entry-point
 * script.
 */
export interface ScriptNonceOptions {
	/** Document in which scripts are loaded. Defaults to the global document. */
	readonly document?: Document;

	/** Explicit entry-point script. */
	readonly rootScript?: HTMLScriptElement | null;

	/**
	 * Explicit nonce override. An empty string or `null` intentionally disables
	 * propagation.
	 */
	readonly nonce?: string | null;

	/**
	 * Selector used to identify the editor entry-point script when
	 * `document.currentScript` is no longer available.
	 *
	 * @default 'script[data-editor-clone-root]'
	 */
	readonly rootSelector?: string;
}

/**
 * Options accepted by {@link loadScript}.
 */
export interface LoadScriptOptions extends ScriptNonceOptions {
	/** Parent that receives the script. Defaults to `document.head`. */
	readonly parent?: ParentNode;

	/** Whether the script is loaded asynchronously. Defaults to `true`. */
	readonly async?: boolean;

	/** Script MIME/module type. */
	readonly type?: string;

	/** Subresource-integrity metadata. */
	readonly integrity?: string;

	/** CORS mode. */
	readonly crossOrigin?: string;

	/** Referrer policy. */
	readonly referrerPolicy?: ReferrerPolicy;

	/** Additional attributes copied to the generated script element. */
	readonly attributes?: Readonly<Record<string, string>>;

	/** Cancels an in-flight load and removes its generated script. */
	readonly signal?: AbortSignal;

	/** Remove a failed script so callers may retry. Defaults to `true`. */
	readonly removeOnError?: boolean;
}

const DEFAULT_ROOT_SELECTOR = 'script[data-editor-clone-root]';
const RESERVED_ATTRIBUTES = new Set([
	'src',
	'nonce',
	'async',
	'type',
	'integrity',
	'crossorigin',
	'referrerpolicy',
]);

/**
 * Finds the nonce that should be propagated to dynamically loaded scripts.
 *
 * Resolution order is explicit override, supplied root script,
 * `document.currentScript`, a marked Editor Clone root script, then the last
 * nonced external script in the document. The last fallback supports ordinary
 * `<script src="…editor-clone…" nonce="…">` bootstrapping without requiring a
 * project-specific marker.
 */
export function resolveScriptNonce(options: ScriptNonceOptions = {}): string | undefined {
	if (options.nonce !== undefined) {
		return normalizeNonce(options.nonce);
	}

	const doc = options.document ?? getGlobalDocument();
	const explicitRoot = options.rootScript;
	if (explicitRoot) {
		return readNonce(explicitRoot);
	}
	if (!doc) {
		return undefined;
	}

	const currentScript = doc.currentScript;
	if (currentScript?.tagName.toLowerCase() === 'script') {
		const currentNonce = readNonce(currentScript as HTMLScriptElement);
		if (currentNonce) {
			return currentNonce;
		}
	}

	const markedRoot = doc.querySelector<HTMLScriptElement>(
		options.rootSelector ?? DEFAULT_ROOT_SELECTOR,
	);
	const markedNonce = markedRoot ? readNonce(markedRoot) : undefined;
	if (markedNonce) {
		return markedNonce;
	}

	const noncedScripts = Array.from(
		doc.querySelectorAll<HTMLScriptElement>('script[src][nonce]'),
	);
	return readNonce(noncedScripts.at(-1) ?? null);
}

/**
 * Loads an external script and propagates the editor entry-point CSP nonce.
 */
export function loadScript(
	source: string | URL,
	options: LoadScriptOptions = {},
): Promise<HTMLScriptElement> {
	const doc = options.document ?? getGlobalDocument();
	if (!doc) {
		return Promise.reject(new Error('Cannot load a script without a DOM document.'));
	}

	const parent = options.parent ?? doc.head ?? doc.documentElement;
	if (!parent) {
		return Promise.reject(new Error('Cannot load a script without a document root.'));
	}

	if (options.signal?.aborted) {
		return Promise.reject(createAbortError());
	}

	const script = doc.createElement('script');
	script.async = options.async ?? true;
	script.src = String(source);

	const nonce = resolveScriptNonce({ ...options, document: doc });
	if (nonce) {
		// Assigning the property is required because browsers intentionally hide
		// nonce attribute values from some DOM reads.
		script.nonce = nonce;
		script.setAttribute('nonce', nonce);
	}
	if (options.type) {
		script.type = options.type;
	}
	if (options.integrity) {
		script.integrity = options.integrity;
	}
	if (options.crossOrigin) {
		script.crossOrigin = options.crossOrigin;
	}
	if (options.referrerPolicy) {
		script.referrerPolicy = options.referrerPolicy;
	}
	for (const [name, value] of Object.entries(options.attributes ?? {})) {
		if (!RESERVED_ATTRIBUTES.has(name.toLowerCase())) {
			script.setAttribute(name, value);
		}
	}

	return new Promise<HTMLScriptElement>((resolve, reject) => {
		const cleanup = (): void => {
			script.removeEventListener('load', handleLoad);
			script.removeEventListener('error', handleError);
			options.signal?.removeEventListener('abort', handleAbort);
		};
		const handleLoad = (): void => {
			cleanup();
			resolve(script);
		};
		const handleError = (): void => {
			cleanup();
			if (options.removeOnError ?? true) {
				script.remove();
			}
			reject(new Error(`Failed to load script: ${script.src}`));
		};
		const handleAbort = (): void => {
			cleanup();
			script.remove();
			reject(createAbortError());
		};

		script.addEventListener('load', handleLoad, { once: true });
		script.addEventListener('error', handleError, { once: true });
		options.signal?.addEventListener('abort', handleAbort, { once: true });
		parent.appendChild(script);
	});
}

function readNonce(script: HTMLScriptElement | null): string | undefined {
	return normalizeNonce(script?.nonce || script?.getAttribute('nonce'));
}

function normalizeNonce(value: string | null | undefined): string | undefined {
	const normalized = value?.trim();
	return normalized || undefined;
}

function getGlobalDocument(): Document | undefined {
	return typeof document === 'undefined' ? undefined : document;
}

function createAbortError(): Error {
	const error = new Error('Script loading was aborted.');
	error.name = 'AbortError';
	return error;
}
