// SPDX-License-Identifier: MIT

import { loadScript } from '@editor-clone/utils';

/**
 * Supported Mermaid diagram themes.
 * @see https://mermaid.js.org/config/theming.html
 */
export type DiagramTheme = 'default' | 'dark' | 'forest' | 'neutral';

/**
 * Configuration for the diagram plugin.
 *
 * When `engine` is `'mermaid'` (default), the plugin will attempt to call
 * `window.mermaid.render()` if the library is already loaded. If a `mermaidUrl`
 * is provided, it will be injected as a `<script>` tag to lazy-load the library.
 *
 * When `engine` is `'custom'`, the caller must supply a `renderDiagram` callback
 * that takes source text and a container element, then renders the diagram.
 */
export interface DiagramConfig {
	/**
	 * The rendering engine to use.
	 * - `'mermaid'`: Uses the Mermaid.js library (loaded from CDN or globally available).
	 * - `'custom'`: Uses the user-supplied `renderDiagram` callback.
	 * @default 'mermaid'
	 */
	readonly engine: 'mermaid' | 'custom';

	/**
	 * Custom rendering function. Required when `engine` is `'custom'`.
	 * When `engine` is `'mermaid'`, this defaults to a function that calls
	 * `window.mermaid.render()`.
	 *
	 * @param source - The diagram source code (e.g. Mermaid syntax).
	 * @param container - The HTMLElement to render the diagram into.
	 * @returns A promise that resolves when rendering is complete.
	 */
	readonly renderDiagram: ( source: string, container: HTMLElement ) => Promise<void>;

	/**
	 * CDN URL from which to load Mermaid.js if it is not already on the page.
	 * Only used when `engine` is `'mermaid'`.
	 * @default 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js'
	 */
	readonly mermaidUrl?: string;

	/**
	 * Mermaid theme to use for rendering.
	 * Only used when `engine` is `'mermaid'`.
	 * @default 'default'
	 */
	readonly theme?: DiagramTheme;

	/**
	 * Explicit CSP nonce for the lazy-loaded Mermaid script. When omitted, the
	 * loader propagates the nonce from the Editor Clone entry-point script.
	 */
	readonly scriptNonce?: string;

	/**
	 * Optional synchronous renderer. When provided, the editing view will
	 * call this function instead of the async `renderDiagram` for the preview.
	 * Takes `{ language, source }` and returns an HTML string.
	 */
	readonly renderer?: ( opts: { language: string; source: string } ) => string;
}

/** Default CDN URL for Mermaid.js. */
export const DEFAULT_MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js';

/** Default diagram theme. */
export const DEFAULT_DIAGRAM_THEME: DiagramTheme = 'default';

/** Interface representing the global `mermaid` object on `window`. */
interface MermaidGlobal {
	initialize( config: Record<string, unknown> ): void;
	render( id: string, source: string ): Promise<{ svg: string }>;
}

/** Augmented window with optional mermaid global. */
interface MermaidWindow extends Window {
	mermaid?: MermaidGlobal;
}

let mermaidLoadPromise: Promise<void> | null = null;
let mermaidRenderCounter = 0;

/**
 * Ensures the Mermaid.js library is loaded. If it is already present on
 * `window.mermaid`, resolves immediately. Otherwise, injects a script tag
 * with the given URL.
 */
function ensureMermaidLoaded( url: string, theme: DiagramTheme, scriptNonce?: string ): Promise<void> {
	const win = typeof window !== 'undefined' ? ( window as unknown as MermaidWindow ) : null;

	if ( win?.mermaid ) {
		win.mermaid.initialize( { startOnLoad: false, theme } );
		return Promise.resolve();
	}

	if ( mermaidLoadPromise ) {
		return mermaidLoadPromise;
	}

	if ( typeof document === 'undefined' ) {
		return Promise.reject( new Error( 'Cannot load Mermaid.js: no DOM available.' ) );
	}

	mermaidLoadPromise = loadScript( url, { nonce: scriptNonce } )
		.then( () => {
			const loadedWin = window as unknown as MermaidWindow;
			if ( loadedWin.mermaid ) {
				loadedWin.mermaid.initialize( { startOnLoad: false, theme } );
			}
			else {
				throw new Error( 'Mermaid.js script loaded but window.mermaid is not available.' );
			}
		} )
		.catch( error => {
			mermaidLoadPromise = null;
			if ( error instanceof Error && error.message.includes( 'window.mermaid' ) ) {
				throw error;
			}
			throw new Error( `Failed to load Mermaid.js from: ${ url }`, { cause: error } );
		} );

	return mermaidLoadPromise;
}

/**
 * Creates the default Mermaid.js render function.
 * Loads the library on demand if not already available.
 */
export function createMermaidRenderer(
	mermaidUrl: string = DEFAULT_MERMAID_URL,
	theme: DiagramTheme = DEFAULT_DIAGRAM_THEME,
	scriptNonce?: string
): ( source: string, container: HTMLElement ) => Promise<void> {
	return async ( source: string, container: HTMLElement ): Promise<void> => {
		await ensureMermaidLoaded( mermaidUrl, theme, scriptNonce );

		const win = typeof window !== 'undefined' ? ( window as unknown as MermaidWindow ) : null;
		if ( !win?.mermaid ) {
			throw new Error( 'Mermaid.js is not available after loading.' );
		}

		const id = `editor-mermaid-${ ++mermaidRenderCounter }`;
		const { svg } = await win.mermaid.render( id, source );
		container.innerHTML = svg;
	};
}

/**
 * Resolves a complete DiagramConfig from a partial user-supplied config.
 * Fills in defaults for missing fields.
 */
export function resolveDiagramConfig( raw?: Partial<DiagramConfig> ): DiagramConfig {
	const engine = raw?.engine ?? 'mermaid';
	const mermaidUrl = raw?.mermaidUrl ?? DEFAULT_MERMAID_URL;
	const theme = raw?.theme ?? DEFAULT_DIAGRAM_THEME;
	const scriptNonce = raw?.scriptNonce;

	const renderDiagram = raw?.renderDiagram ??
		( engine === 'mermaid' ? createMermaidRenderer( mermaidUrl, theme, scriptNonce ) : defaultNoop );

	return { engine, renderDiagram, mermaidUrl, theme, scriptNonce, renderer: raw?.renderer };
}

async function defaultNoop( _source: string, container: HTMLElement ): Promise<void> {
	container.textContent = 'No diagram renderer configured.';
}
