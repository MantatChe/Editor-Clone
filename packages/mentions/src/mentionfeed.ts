// SPDX-License-Identifier: MIT

/**
 * Configuration interface for a single mention feed source.
 *
 * The `marker` character (default `'@'`) triggers the autocomplete panel.
 * `feed` is either a static array of mention names or an async function
 * returning filtered results for a given query string.
 *
 * @example
 * ```ts
 * const feed: MentionFeedConfig = {
 *   marker: '@',
 *   feed: ['Alice', 'Bob', 'Charlie'],
 *   minimumCharacters: 1,
 * };
 * ```
 */
export interface MentionFeedConfig {
	/**
	 * The trigger character that opens the autocomplete panel.
	 * Defaults to `'@'`.
	 */
	readonly marker?: string;

	/**
	 * A static list of mention names or an async function returning
	 * matching names for the typed query.
	 */
	readonly feed: readonly string[] | ((query: string) => Promise<readonly string[]>);

	/**
	 * Optional renderer used by integrations that replace the default text-only
	 * suggestion row.
	 */
	readonly itemRenderer?: ItemRenderer;

	/**
	 * Minimum number of characters typed after the marker before
	 * filtering begins. Defaults to `1`.
	 */
	readonly minimumCharacters?: number;

	/**
	 * Accessible message rendered while an asynchronous feed request is
	 * pending. Defaults to {@link DEFAULT_MENTION_LOADING_TEXT}.
	 */
	readonly loadingText?: string;

	/**
	 * Accessible message rendered if an asynchronous feed request rejects.
	 * Defaults to {@link DEFAULT_MENTION_ERROR_TEXT}.
	 */
	readonly errorText?: string;
}

export type MentionFeed = MentionFeedConfig['feed'];

export type ItemRenderer = (item: string) => HTMLElement | string;

/**
 * Top-level editor config key for the mentions feature.
 *
 * @example
 * ```ts
 * ClassicEditor.create(element, {
 *   mention: {
 *     feeds: [
 *       { marker: '@', feed: ['Alice', 'Bob'] },
 *     ],
 *   },
 * });
 * ```
 */
export interface MentionConfig {
	readonly feeds?: readonly MentionFeedConfig[];
}

/** Default marker character. */
export const DEFAULT_MENTION_MARKER = '@';

/** Default minimum characters before filtering. */
export const DEFAULT_MINIMUM_CHARACTERS = 1;

/** Default visible and live-region message for a pending autocomplete feed. */
export const DEFAULT_MENTION_LOADING_TEXT = 'Loading suggestions';

/** Default visible and live-region message for a failed autocomplete feed. */
export const DEFAULT_MENTION_ERROR_TEXT = 'Could not load suggestions';

/**
 * Resolve a feed config into a normalized query function.
 */
export function createFeedQueryFunction(
	feed: MentionFeedConfig['feed'],
): (query: string) => Promise<readonly string[]> {
	if (typeof feed === 'function') {
		return feed;
	}
	const staticFeed = feed;
	return async (query: string) => {
		const lower = query.toLowerCase();
		return staticFeed.filter(item => item.toLowerCase().includes(lower));
	};
}
