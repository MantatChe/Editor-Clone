// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';

export interface BlockToolbarTypeOption {
	readonly model: string;
	readonly label: string;
}

export interface BlockToolbarConfig {
	readonly enabled?: boolean;
	readonly container?: HTMLElement | null;
	readonly offset?: number;
	readonly types?: readonly (string | BlockToolbarTypeOption)[];
	readonly items?: readonly string[];
	readonly icon?: string | null;
}

export type BlockToolbarConfigInput = false | BlockToolbarConfig | undefined;

export interface BlockToolbarAnchor {
	readonly rect: DOMRectReadOnly;
	readonly containerRect: DOMRectReadOnly;
	readonly viewportWidth: number;
	readonly viewportHeight: number;
	readonly offset?: number;
	readonly blockName: string;
	readonly blockIndex: number;
}

export interface BlockToolbarPosition {
	readonly left: number;
	readonly top: number;
	readonly placement: 'left' | 'inside-left';
}

export interface BlockToolbarTarget {
	readonly block: model.Element;
	readonly blockIndex: number;
	readonly rect: DOMRectReadOnly;
}

export interface CopyBlockLinkOptions {
	readonly target?: unknown;
	readonly baseUrl?: string | null;
}
