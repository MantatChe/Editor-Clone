// SPDX-License-Identifier: MIT

import type { PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Widget } from '@editor-clone/widget';
import { Heading } from '@editor-clone/heading';
import { BlockQuote } from '@editor-clone/block-quote';
import { HorizontalLine } from '@editor-clone/horizontal-line';
import { CodeBlock } from '@editor-clone/code-block';
import { Math } from '@editor-clone/math';
import { Diagram } from '@editor-clone/diagram';
import { RichEmbedCard } from '@editor-clone/rich-embed-card';
import { FloatingToolbar } from '@editor-clone/floating-toolbar';
import { BlockToolbar } from '@editor-clone/block-toolbar';
import { ContextualToolbar } from '@editor-clone/contextual-toolbar';
import { CommandPalette } from '@editor-clone/command-palette';
import { Alignment } from '@editor-clone/alignment';
import { Indent } from '@editor-clone/indent';
import { LineHeight } from '@editor-clone/line-height';
import { Style } from '@editor-clone/style';
import { List } from '@editor-clone/list';
import { ListProperties } from '@editor-clone/list-properties';
import { MultiLevelList } from '@editor-clone/multi-level-list';
import { TodoList } from '@editor-clone/todo-list';
import { Table } from '@editor-clone/table';
import { Image, ImageOptimizer } from '@editor-clone/image';
import { ImageResize } from '@editor-clone/image-resize';
import { ImageStyle } from '@editor-clone/image-style';
import { ImageCaption } from '@editor-clone/image-caption';
import { Link } from '@editor-clone/link';
import { Bookmark } from '@editor-clone/bookmark';
import { Bold, Code, Italic, Strikethrough, Subscript, Superscript, Underline } from '@editor-clone/basic-styles';
import { Font } from '@editor-clone/font';
import { Color } from '@editor-clone/color';
import { Highlight } from '@editor-clone/highlight';
import { RemoveFormat } from '@editor-clone/remove-format';
import { Typing } from '@editor-clone/typing';
import { Undo } from '@editor-clone/undo';
import { Clipboard } from '@editor-clone/clipboard';
import { PasteFromOffice } from '@editor-clone/paste-from-office';
import { SelectAll } from '@editor-clone/select-all';
import { Enter } from '@editor-clone/enter';
import { HardBreak } from '@editor-clone/hard-break';
import { GapCursor } from '@editor-clone/gap-cursor';
import { Placeholder } from '@editor-clone/placeholder';
import { TrailingNode } from '@editor-clone/trailing-node';
import { BlockSelection } from '@editor-clone/block-selection';
import { DragHandle } from '@editor-clone/drag-handle';
import { Details } from '@editor-clone/details';
import { Admonition } from '@editor-clone/admonition';
import { InvisibleCharacters } from '@editor-clone/invisible-characters';

/** Default plugin set for `ClassicEditor.create()` when `plugins` is omitted. */
export const CLASSIC_EDITOR_PLUGINS: ReadonlyArray<PluginConstructor> = [
	Paragraph,
	Widget,
	Heading,
	BlockQuote,
	HorizontalLine,
	CodeBlock,
	Math,
	Diagram,
	RichEmbedCard,
	Alignment,
	Indent,
	LineHeight,
	Style,
	List,
	MultiLevelList,
	ListProperties,
	TodoList,
	Table,
	Image,
	ImageStyle,
	ImageResize,
	ImageCaption,
	ImageOptimizer,
	Link,
	Bookmark,
	Bold,
	Italic,
	Underline,
	Strikethrough,
	Subscript,
	Superscript,
	Code,
	Font,
	Color,
	Highlight,
	RemoveFormat,
	Typing,
	Undo,
	Clipboard,
	PasteFromOffice,
	SelectAll,
	HardBreak,
	GapCursor,
	Placeholder,
	TrailingNode,
	Details,
	Admonition,
	InvisibleCharacters,
	BlockSelection,
	DragHandle,
	BlockToolbar,
	ContextualToolbar,
	CommandPalette,
	FloatingToolbar,
	Enter,
];
