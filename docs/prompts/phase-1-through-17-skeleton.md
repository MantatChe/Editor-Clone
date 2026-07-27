# Phases 1-23 — Slice Skeletons

**Version**: 1.2.0
**Status**: Skeleton only. Per the meta-guide in `PROMPT-MANUAL.md` §6, each slice's prompt body is to be filled in **at the start of its parent phase**, using the actual API surface produced by upstream slices. The skeletons here lock the dependency graph, file scopes, acceptance criteria, and the spec file path; the actual prompt body is intentionally left as `TBD — author per §6 meta-guide`.

**Total slices**: ~145 across 23 phases.
**Every slice in this document** implicitly inherits:

- The full compliance preamble from `PROMPT-MANUAL.md` §5.1 (legal hard rules + performance/leanness rules 8-14)
- The 7 quality gates from §4 (license / similarity / schema regression / golden fixtures / demo regression / IME composition / browser smoke via `pnpm test:browser`)
- The two-stage review discipline: §4A Self-Review Pass (writer's session) THEN §4B Adversarial Reviewer Pass (FRESH AI context, hostile prompt) — both reports must appear in PR description
- The `// SPDX-License-Identifier: MIT` header on every new file
- The two-tier similarity scan (Tier A 15% / Tier B 8%) per LICENSE-POLICY.md §6.2

When you copy a slice's template into a working scratch file to drive an AI agent, include all of the above implicitly by pasting the canonical preamble from §5.1 verbatim at the top.

> Filename note: this file keeps its historical `phase-1-through-17-skeleton.md` path so old review links keep working. Its contents now extend through Phase 23.

## Clean-room external feature-gap extension

Phases 18-22 were added after a clean-room feature-surface comparison against permissive public projects only:

- Tiptap (`MIT`) — public extension catalog: mentions, details, character count, drag handle, gap cursor, invisible characters, table/media/code/math-related affordances.
- ProseMirror (`MIT`) — modular state/view/model/transform/history/collab/inputrules/gapcursor/list architecture.
- Lexical (`MIT`) — package surface for file, hashtag, markdown, table, yjs collaboration, accessibility, serialization.
- Slate (`MIT`) — examples for mentions, tables, paste HTML, images, hover toolbar, deeply nested custom documents.
- Quill (`BSD-3-Clause`) — formats/modules including direction, formula, image/video embeds, clipboard/history/syntax.
- Trix (`MIT`) — attachment lifecycle and file-drop events.
- Editor.js (`Apache-2.0`) — block tools such as warning, attaches, delimiter, raw HTML, nested list, block drag/drop/cross-block selection roadmap.
- Milkdown (`MIT`) — Markdown-first WYSIWYG / plugin-driven integration shape.
- XNote (`MIT` as shown by GitHub repository metadata) — toolbar layouts, i18n, file upload, pasted base64-image replacement, mentions, collaboration.

Excluded / not used for implementation guidance:

- Reference Editor source, docs, bundles, and package internals (clean-room boundary).
- TinyMCE source/docs for feature parity, because common current distribution paths are GPL/commercial and not part of this permissive-only pass.
- `@textbus/core` npm package implementation while npm metadata reports `GPL-3.0-only`; Textbus/XNote are feature-surface references only until the repo-vs-npm license mismatch is resolved by legal review.

---

## Skeleton notation

Each slice shows only the fields that vary from the canonical template:

```
### P{phase}-S{slice} — {Feature}
- Pre: {dependency list}
- Files: {may-touch summary}
- Locked: {must-not-touch summary}
- Deps: {new deps if any; "none" otherwise}
- Spec: specs/phase-{N}/{slice}.md
- AC: {key acceptance bullets}
- Notes: {risks, edge-case pointers, perf budget if hot path}
```

All slices share:

- Pre-condition `LICENSE-POLICY.md` read; manual read; architecture chapter relevant to slice read.
- Gates 1-7 (`pnpm typecheck`, `pnpm test`, `pnpm test:ime`, `pnpm test:fixtures`, `pnpm test:regression`, `pnpm build`, `pnpm ci:licenses`, `pnpm -w run ci:api-extractor`, `pnpm test:browser`) + Self-Review Pass + Report in PR description.

---

## Phase 1 — Text Formatting (8 slices)

**Goal**: Beyond Bold (P0-S11), add the remaining inline styles, font/color, highlight, and remove-formatting. After Phase 1 the editor has a full inline-formatting toolbar.

### P1-S01 — Italic

- Pre: P0-S12
- Files: `packages/basic-styles/src/italic/**`, `packages/basic-styles/src/index.ts` (re-export)
- Locked: every prior package's source
- Deps: none
- Spec: `specs/phase-1/italic.md`
- AC: same shape as Bold; AttributeElement priority must produce `<em><strong>x</strong></em>` not `<strong><em>...` when combined with bold; round-trip `<i>`, `<em>`, `<span style="font-style:italic">`; Ctrl+I.
- Notes: priority resolution is the only subtle bit; reuse the same nesting test fixtures as Bold and extend.

### P1-S02 — Underline

- Pre: P1-S01
- Files: `packages/basic-styles/src/underline/**`
- Deps: none
- AC: round-trip `<u>` and `<span style="text-decoration:underline">`; Ctrl+U.
- Notes: do not also handle text-decoration:overline/line-through here.

### P1-S03 — Strikethrough

- Pre: P1-S01
- Files: `packages/basic-styles/src/strikethrough/**`
- AC: round-trip `<s>`, `<strike>`, `<del>`, `<span style="text-decoration:line-through">`.

### P1-S04 — Code (inline)

- Pre: P1-S01
- Files: `packages/basic-styles/src/code/**`
- AC: round-trip `<code>`; Schema disallows other inline attributes inside `code` (no bold-inside-code; spec out the matrix); keystroke none by default.
- Notes: spec the schema interaction with bold/italic carefully.

### P1-S05 — Subscript & Superscript

- Pre: P1-S01
- Files: `packages/basic-styles/src/subscript/**`, `packages/basic-styles/src/superscript/**`
- AC: `<sub>` / `<sup>` round-trip; mutually exclusive on same text (toggling sup on already-sub text replaces).

### P1-S06 — Font (family + size)

- Pre: P1-S01
- Files: `packages/font/**`
- Deps: none
- AC: model attributes `fontFamily` / `fontSize`; downcast to `<span style="font-family:..."` and `<span style="font-size:...">`; toolbar dropdowns; configurable presets.
- Notes: spec out unit handling (px, pt, em, rem, named keywords); merging with bold's `<strong>` priority.

### P1-S07 — Color (foreground & background) + Highlight

- Pre: P1-S06
- Files: `packages/color/**`, `packages/highlight/**`
- Deps: `vanilla-colorful@^0.7` (MIT, already whitelisted)
- AC: dropdown with palette + custom color picker; model attrs `fontColor`, `fontBackgroundColor`, `highlight` (named markers like `yellowMarker`, `greenMarker`, `pinkMarker`, `redPen`, `greenPen`); round-trip with various color formats (hex, rgb, named).

### P1-S08 — RemoveFormat

- Pre: P1-S01 .. P1-S07
- Files: `packages/remove-format/**`
- AC: a command that walks selection and strips ALL inline attributes registered as `isFormatting: true`; toolbar button; preserves `link`, `comment`, `suggestion` (those are not "formatting").
- Notes: introduces a schema flag `isFormatting` on attribute definitions.

---

## Phase 2 — Block Formatting (8 slices)

**Goal**: Add the block-level structure features.

### P2-S01 — Headings (h1-h6 configurable)

- Pre: P1-S08
- Files: `packages/heading/**`
- AC: configurable heading levels (default h2-h4); dropdown UI; schema registers each heading element; Markdown-like autoformat (`# `, `## `) deferred to Phase 9.
- Notes: integrate with Paragraph's "convert block" pattern.

### P2-S02 — BlockQuote

- Pre: P2-S01
- Files: `packages/block-quote/**`
- AC: `<blockquote>` wraps paragraphs; can be nested; toolbar toggle; Enter inside empty `<blockquote>` exits the quote.

### P2-S03 — HorizontalLine

- Pre: P2-S01
- Files: `packages/horizontal-line/**`
- AC: insert `<hr>` block element; treated as an object element (isObject).
- Notes: use `EmptyElement` in the view; widget selection handles in editing pipeline.

### P2-S04 — CodeBlock

- Pre: P2-S01
- Files: `packages/code-block/**`
- Deps: `prismjs@^1` (MIT)
- AC: `<pre><code class="language-X">...</code></pre>`; language dropdown; Tab inserts spaces; Shift-Tab dedents; preserves newlines.

### P2-S05 — Alignment

- Pre: P2-S01
- Files: `packages/alignment/**`
- AC: attribute on block elements (`alignment: 'left'|'right'|'center'|'justify'`); downcast to `style="text-align:..."` (also configurable to class-based via `class="ck-align-..."`).

### P2-S06 — Indent (block indentation)

- Pre: P2-S01
- Files: `packages/indent/**`
- AC: increase/decrease block indent via toolbar; supports paragraphs and headings (lists are handled in Phase 3).

### P2-S07 — LineHeight

- Pre: P2-S01
- Files: `packages/line-height/**`
- AC: attribute on block elements; configurable presets; downcast to `style="line-height:..."`.

### P2-S08 — Styles (named style application)

- Pre: P2-S05, P2-S07
- Files: `packages/style/**`
- AC: declarative "named styles" (a config of `{name, element, classes, ...}`) that toggle on selection; dropdown UI; integrates with GHS (Phase 8) for arbitrary class management.

---

## Phase 3 — Lists (6 slices)

**Goal**: Bulleted, numbered, todo, with properties and multi-level support.

### P3-S01 — Basic Bulleted & Numbered Lists

- Pre: P2-S08
- Files: `packages/list/**`
- AC: `<ul>` and `<ol>` upcast/downcast; Enter inside list item splits it; Backspace at start of empty item exits the list; Tab/Shift-Tab indent/dedent.
- Notes: list items are model elements `listItem` with `listType` attribute and `listIndent` attribute. Hot path: list normalization runs on every change.

### P3-S02 — Multi-block list items

- Pre: P3-S01
- Files: `packages/list/src/multiblock/**`
- AC: a list item may contain paragraphs, headings, code blocks, nested lists.
- Notes: complex schema interactions; spec carefully.

### P3-S03 — To-do Lists

- Pre: P3-S01
- Files: `packages/todo-list/**`
- AC: checkbox-prefixed list items; `<ul class="todo-list"><li><label><input type="checkbox" disabled>...`; click toggles state; Ctrl/Cmd+Enter toggles current item.

### P3-S04 — List Styles (markers)

- Pre: P3-S01
- Files: `packages/list-properties/src/styles/**`
- AC: configurable bullet styles (disc, circle, square) and number styles (decimal, lower-roman, upper-roman, lower-latin, upper-latin); dropdown UI; per-list attribute.

### P3-S05 — List Properties (start, reversed)

- Pre: P3-S04
- Files: `packages/list-properties/src/properties/**`
- AC: numbered lists support `start` and `reversed` attributes; dialog UI.

### P3-S06 — Multi-level Lists (legal-style)

- Pre: P3-S05
- Files: `packages/multi-level-list/**`
- AC: lists with hierarchical numbering (1, 1.1, 1.1.1); dedicated UI; preserves numbering across paste from Word.
- Notes: most complex list slice; reuse the multi-block infrastructure from P3-S02.

---

## Phase 4 — Links & Bookmarks (4 slices)

### P4-S01 — Basic Link (inline)

- Pre: P3-S06
- Files: `packages/link/**`
- AC: model attribute `linkHref` on $text; downcast to `<a href="...">`; balloon UI for create/edit/unlink; Ctrl+K opens the create balloon.

### P4-S02 — Link decorators (target, rel, manual & automatic)

- Pre: P4-S01
- Files: `packages/link/src/decorators/**`
- AC: configurable automatic decorators (`{ mode: 'automatic', callback: href => /^https?:/.test(href), attributes: { target: '_blank', rel: 'noopener noreferrer' } }`) and manual decorators (UI toggles in the balloon).

### P4-S03 — AutoLink (URL typing → link)

- Pre: P4-S01
- Files: `packages/link/src/autolink/**`
- AC: typing a URL followed by space converts it to a link; Backspace immediately after the conversion undoes only the conversion (not the typed character).

### P4-S04 — Bookmarks (anchors)

- Pre: P4-S01
- Files: `packages/bookmark/**`
- AC: insertable anchor (`<a id="..." class="ck-bookmark">`); link can reference a bookmark name via dropdown of existing bookmarks; balloon UI for naming.

---

## Phase 5 — Tables (8 slices)

### P5-S01 — Table editing core (insert, navigate, basic structure)

- Pre: P4-S04
- Files: `packages/table/src/core/**`
- AC: insert a table via toolbar (rows × cols picker); arrow keys + Tab navigate cells; Enter inside a cell splits paragraph (not row); model: `table > tableRow > tableCell > paragraph`.
- Notes: most complex schema in the engine; hot path for navigation.

### P5-S02 — Table row/column add/remove + selection

- Pre: P5-S01
- Files: `packages/table/src/structure/**`
- AC: balloon toolbar appears when caret inside table; insert row above/below; insert column left/right; remove row/column; select row/column.

### P5-S03 — Cell merge/split

- Pre: P5-S02
- Files: `packages/table/src/merge/**`
- AC: select multi-cell range, merge into one; split a cell horizontally/vertically; preserves content; updates colspan/rowspan.

### P5-S04 — Table Properties (table-level)

- Pre: P5-S03
- Files: `packages/table-properties/src/table/**`
- AC: dialog for table-level styles: borders, background, dimensions, alignment.

### P5-S05 — Cell Properties (cell-level)

- Pre: P5-S04
- Files: `packages/table-properties/src/cell/**`
- AC: dialog for cell-level: padding, borders, background, alignment, width.

### P5-S06 — Column Resize

- Pre: P5-S02
- Files: `packages/table/src/resize/**`
- AC: drag handles between columns resize; respects min-width; persists `tableColumnWidth` attribute.

### P5-S07 — Table Captions

- Pre: P5-S02
- Files: `packages/table/src/caption/**`
- AC: `<caption>` element; toolbar button to add/remove; placeholder when empty.

### P5-S08 — Layout Tables + Plain Table Output

- Pre: P5-S07
- Files: `packages/layout-table/**`, plus a config flag in `packages/table` for plain output
- AC: a distinct `layoutTable` element with no `<table>` chrome (no borders by default); used for page layout. Plain table output strips the `<figure>` wrapper in `getData()` for email compatibility.

---

## Phase 6 — Images (9 slices)

### P6-S01 — Block & Inline images (no upload yet, just rendering + paste-as-base64)

- Pre: P5-S08
- Files: `packages/image/src/core/**`
- AC: `image` (block) and `imageInline` model elements; widget rendering with selection handle; paste a base64-encoded image works.
- Notes: hot path for widget selection; introduces the widget infrastructure.

### P6-S02 — Image Upload (via abstract Upload Adapter)

- Pre: P6-S01
- Files: `packages/image-upload/**`
- AC: paste/drop an image triggers an upload through an `UploadAdapter` interface; placeholder image during upload; error states.
- Notes: only the abstract interface here; concrete adapters (Base64, Simple, Uploadcare-like) come in Phase 15.

### P6-S03 — Image Resize (drag handles)

- Pre: P6-S01
- Files: `packages/image-resize/**` (see `docs/decisions/D-001-image-package-layout.md`)
- Spec: `specs/phase-6/image-resize.md`
- AC: 4 corner drag handles only (NW/NE/SE/SW); drag updates editing view width only; pointerup commits one `width` AttributeOperation; Shift+Arrow nudge; Escape cancels view-only preview.

### P6-S04 — Image Captions

- Pre: P6-S01
- Files: `packages/image-caption/**`
- AC: `<figure><img><figcaption>` structure for block images; toolbar toggle.

### P6-S05 — Image Alt Text

- Pre: P6-S01
- Files: `packages/image/src/alt/**`
- AC: dialog to edit alt; warning UI if missing (configurable).

### P6-S06 — Image Insert via URL

- Pre: P6-S01
- Files: `packages/image/src/insert-via-url/**`
- AC: dropdown + URL input; inserts image with that src.

### P6-S07 — Image Styles (predefined display variants)

- Pre: P6-S04
- Files: `packages/image-style/**`
- AC: configurable styles (full, side, alignLeft, alignRight, alignCenter); toolbar buttons; toggles model attribute `imageStyle`.

### P6-S08 — Block Image Linking

- Pre: P6-S07
- Files: `packages/image/src/link/**`
- AC: balloon button to wrap a block image in `<a href="...">`; useful for banners.

### P6-S09 — Image Optimizer integration point (hooks only)

- Pre: P6-S07
- Files: `packages/image/src/optimizer/**`
- AC: defines an `ImageOptimizer` interface (crop, rotate, flip, mirror) and triggers via a balloon button; the actual UI implementations (CKBox-like, Uploadcare-like) ship in Phase 15.

---

## Phase 7 — Clipboard hardening (5 slices)

### P7-S01 — HTML paste (replace P0-S12 stub)

- Pre: P6-S09
- Files: `packages/clipboard/src/html/**`
- AC: paste HTML triggers the upcast pipeline through DataController; allowed-element list (anything not in current schema is stripped or routed through GHS in Phase 8).

### P7-S02 — Paste from Office (Word + Excel)

- Pre: P7-S01
- Files: `packages/paste-from-office/**`
- AC: detect MSO markup signatures; run dedicated normalization (lists, fonts, tables, headers); preserve numbering; downgrade unsupported features gracefully.
- Notes: HIGHEST-RISK SLICE in this phase. Per architecture Ch. 10 R3: must derive from FIRST PRINCIPLES against a clean-room fixture corpus. Do NOT consult any existing implementation.

### P7-S03 — Paste from Google Docs

- Pre: P7-S02
- Files: `packages/paste-from-office/src/google-docs/**`
- AC: similar normalization for Google Docs HTML.

### P7-S04 — Drag and Drop

- Pre: P7-S01
- Files: `packages/clipboard/src/dragdrop/**`
- AC: drag content within editor (move); drag from another editor (copy); drag external files (delegates to ImageUpload for images).

### P7-S05 — Paste Markdown (experimental)

- Pre: P7-S01
- Files: `packages/clipboard/src/markdown/**`
- Deps: `marked@^12` (MIT)
- AC: detect Markdown-shaped clipboard text, parse to HTML, then run through HTML paste pipeline. Conflict declaration: cannot be used simultaneously with the Markdown I/O plugin (Phase 8 P8-S04).

---

## Phase 8 — HTML I/O (7 slices)

### P8-S01 — General HTML Support (GHS)

- Pre: P7-S05
- Files: `packages/general-html-support/**`
- AC: configuration of allow/disallow rules for arbitrary HTML elements/attributes/styles/classes; preserves unknown HTML via wrapping in special schema elements; survives round-trips.
- Notes: most complex Schema interaction in the project. Spec carefully — this is the rule-of-three for the Schema design.

### P8-S02 — HTML Embed (block embeddable HTML snippet)

- Pre: P8-S01
- Files: `packages/html-embed/**`
- AC: a widget with a code editor for arbitrary HTML; preview mode renders the HTML inside a sandboxed iframe (`srcdoc`); save returns to widget view.

### P8-S03 — HTML Comments preservation

- Pre: P8-S01
- Files: `packages/html-comment/**`
- AC: `<!-- ... -->` round-trip via model `HtmlComment` element. Conflict with Markdown output (markdown can't carry comments).

### P8-S04 — Markdown Input and Output

- Pre: P8-S01
- Files: `packages/markdown-gfm/**`
- Deps: `marked@^12` (MIT)
- AC: replaces `HtmlDataProcessor` with a `MarkdownDataProcessor`; supports GFM tables, fenced code blocks, task lists; lossy mapping documented.

### P8-S05 — Source Editing

- Pre: P8-S01
- Files: `packages/source-editing/**`
- AC: a toolbar toggle replaces the editable with a textarea showing current `getData()`; switch back applies via `setData()`.

### P8-S06 — Enhanced Source Editing (syntax-highlighted, modal)

- Pre: P8-S05
- Files: `packages/source-editing/src/enhanced/**`
- Deps: `@codemirror/state@^6`, `@codemirror/view@^6`, `@codemirror/lang-html@^6` (all MIT — VERIFY transitive deps before adding to whitelist; this is a proposal-PR worthy addition)
- AC: modal source editor with HTML syntax highlighting and basic validation. Conflict with Source Editing (P8-S05): only one of the two may be enabled.

### P8-S07 — Full Page HTML

- Pre: P8-S01
- Files: `packages/full-page-html/**`
- AC: a distinct DataProcessor preserves `<html>`, `<head>`, `<body>`; editing operates only on body; head metadata round-trips.

---

## Phase 9 — Productivity (12 slices)

### P9-S01 — Find and Replace

- Pre: P8-S07
- Files: `packages/find-and-replace/**`
- AC: balloon UI; finds across the model (text only, not attributes); highlights matches via `findResult:N` markers; supports case-sensitive, whole word, regex; replace single + replace all.

### P9-S02 — Show Blocks

- Pre: P8-S07
- Files: `packages/show-blocks/**`
- AC: a toggle that overlays semantic block labels (`P`, `H2`, `BLOCKQUOTE`) on every block element via CSS.

### P9-S03 — Autoformat (Markdown-like inline triggers)

- Pre: P8-S04
- Files: `packages/autoformat/**`
- AC: typing `**x**` → bold; `*x*` → italic; `# ` at start of line → h1; ``` opens code block; etc. Configurable per format.

### P9-S04 — Special Characters

- Pre: P9-S02
- Files: `packages/special-characters/**`
- AC: dialog with categorized character grid; predefined sets (currency, math, arrows, latin, mathematical, text).

### P9-S05 — Emoji (`:` trigger)

- Pre: P9-S04
- Files: `packages/emoji/**`
- Deps: `emoji-regex@^10`, `@emoji-mart/data@^1` (MIT)
- AC: typing `:` opens a picker; search by name; insert via Enter; toolbar button for picker.

### P9-S06 — Automatic Text Transformations

- Pre: P9-S03
- Files: `packages/auto-text-transform/**`
- AC: configurable transformations: `(c)` → ©, `(r)` → ®, `(tm)` → ™, `1/2` → ½, em/en dashes, smart quotes, etc.

### P9-S07 — Case Change

- Pre: P9-S02
- Files: `packages/case-change/**`
- AC: toolbar dropdown: UPPER, lower, Title Case, Sentence case applied to selection.

### P9-S08 — Format Painter

- Pre: P1-S08
- Files: `packages/format-painter/**`
- AC: toolbar button "copies" all inline + block attributes from current selection; cursor changes to paintbrush; clicking on target text applies them; double-click locks the painter for multiple applications.

### P9-S09 — Slash Commands (Notion-like)

- Pre: P9-S04, P2-S01
- Files: `packages/slash-commands/**`
- AC: typing `/` at the start of an empty paragraph opens a command menu; configurable commands list; navigate with arrow keys, insert with Enter.

### P9-S10 — Mentions (@user, #tag)

- Pre: P4-S01
- Files: `packages/mention/**`
- AC: typing `@` or `#` opens a dropdown of suggestions (provided by the integrator via an async feed); inserted as model elements with `mention:{id, name}` attribute.

### P9-S11 — Merge Fields ({{ }})

- Pre: P9-S10
- Files: `packages/merge-fields/**`
- AC: typing `{{` opens a picker; inserts placeholder elements with `mergeField:{name}` attribute; round-trip via `<span class="merge-field" data-name="...">`.

### P9-S12 — Templates + Fullscreen

- Pre: P9-S11, P6-S01
- Files: `packages/templates/**`, `packages/fullscreen/**`
- AC: Templates: dropdown of predefined content snippets; insert at caret. Fullscreen: toolbar button toggles full viewport mode; restores on Escape.

---

## Phase 10 — Page Management (6 slices)

### P10-S01 — Document Outline

- Pre: P2-S01
- Files: `packages/document-outline/**`
- AC: a sidebar panel listing all headings hierarchically; click jumps to that heading; updates reactively.

### P10-S02 — Table of Contents (in-content widget)

- Pre: P10-S01
- Files: `packages/table-of-contents/**`
- AC: insertable widget; lists headings; configurable depth; updates on content change.

### P10-S03 — Footnotes

- Pre: P4-S04
- Files: `packages/footnote/**`
- AC: inline footnote marker + footnote content area at end of document; numbered automatically; round-trip.

### P10-S04 — Page Breaks (manual)

- Pre: P2-S03
- Files: `packages/page-break/**`
- AC: an insertable widget representing a manual page break; renders as a line with label in editing; round-trip as `<div class="page-break">`.

### P10-S05 — Pagination (visual)

- Pre: P10-S04
- Files: `packages/pagination/**`
- AC: visual page boundaries overlaid on the editable based on configured page size + margins; updates on resize; conflict with `Pagination` already enabled (only one instance per editor).
- Notes: hot path — runs on every change.

### P10-S06 — Content Minimap

- Pre: P10-S05
- Files: `packages/content-minimap/**`
- AC: sidebar scaled-down preview of the document with viewport indicator; click jumps.

---

## Phase 11 — Media Embed (3 slices)

### P11-S01 — Media Embed (basic)

- Pre: P6-S09
- Files: `packages/media-embed/**`
- AC: insertable widget; URL field; configurable providers (YouTube, Vimeo, Instagram, Twitter/X, Google Maps); renders provider-specific iframe (server-side oEmbed lookup not required; configurable URL → iframe template).

### P11-S02 — Media Embed Resize

- Pre: P11-S01
- Files: `packages/media-embed/src/resize/**`
- AC: drag handles per Image Resize pattern.

### P11-S03 — Media Embed Styles

- Pre: P11-S01
- Files: `packages/media-embed/src/style/**`
- AC: predefined display variants (block, side, etc.).

---

## Phase 12 — Other (4 slices)

### P12-S01 — Text Part Language (BCP-47 lang attribute)

- Pre: P4-S01
- Files: `packages/text-part-language/**`
- AC: dropdown to set the language of selected text; sets `lang` and `dir` attributes; round-trip via `<span lang="..." dir="...">`.

### P12-S02 — Word and Character Count

- Pre: P0-S12
- Files: `packages/word-count/**`
- AC: observable `words` and `characters`; renderable container the integrator places in their UI; respects Unicode segmentation.

### P12-S03 — Document Title

- Pre: P2-S01
- Files: `packages/document-title/**`
- AC: a special required first element (h1-like) for the document title; cannot be deleted; cannot have siblings before it.

### P12-S04 — Email Configuration Helper

- Pre: many (mostly a configuration package + tests for compatibility)
- Files: `packages/email-helper/**`
- AC: a config preset that enables Plain Table Output, inline-style export hooks, disables features incompatible with email clients; ships a tested baseline editor configuration for email composition.

---

## Phase 13 — Collaboration Foundations (8 slices)

**Goal**: Complete the OT engine, the wire protocol, and the persistence layer needed to support real-time collab in Phase 14. This is the riskiest phase of the project.

### P13-S01 — Complete OT transform matrix (fill remaining cells; do NOT rewrite the P0-S04b core)

- Pre: P12-S04, P0-S04b (minimum-viable OT lives there; engine.frozen.api.md is locked)
- Files:
  - `packages/engine/src/model/operation/transform_{move,split,merge,rename,rootattribute}_*.ts` (new per-pair handlers)
  - `packages/engine/src/model/operation/transform.ts` (register new handlers in the dispatch table; do NOT change `transform()` signature, `TransformContext` shape, or any handler frozen by P0-S04b)
  - tests: per-pair tests + an expanded property test covering all 121 cells
- Locked (MUST NOT touch): `packages/engine/etc/engine.frozen.api.md`, the existing 6 handlers from P0-S04b, the dispatch infrastructure
- Deps: none beyond what P0-S04b already added (`fast-check`)
- AC:
  1. Every cell of the 11×11 operation pair matrix has a tested handler (no `NotYetImplementedError` thrown for any combination of the supported Operation types).
  2. Property-based test runs 100k random sequences over the full operation set (Insert/Remove/Reinsert/Move/Attribute/Rename/Split/Merge/Marker/RootAttribute/NoOp) and verifies TP1 + TP2 convergence.
  3. Fuzz harness runs in CI on every PR that touches `packages/engine/src/model/operation/`.
  4. Tier B similarity threshold (8%) applies to all `transform_*.ts` files; passes.
  5. The "Phase 13 OT matrix backlog" tracking issue (opened at end of P0) is closed.
- Notes: HOT PATH. Perf budget per architecture §8.7: 10k random op pairs < 200 ms. Scope is now significantly smaller than originally projected because P0-S04b already shipped the 6 core handlers + dispatch + property-test infrastructure; this slice is purely filling in remaining cells.

### P13-S02 — Operation serialization stability

- Pre: P13-S01
- Files: `packages/engine/src/model/operation/serialization.ts`
- AC: serialized op JSON is forward-stable (older clients can interpret newer ops, or get a graceful "unknown op" rejection); version field in serialized form.

### P13-S03 — Versioning & Snapshot/Replay

- Pre: P13-S02
- Files: `packages/engine/src/model/snapshot.ts`
- AC: `Document.toSnapshot()` produces a serializable snapshot; `Document.fromSnapshot()` reconstructs; replay applies a list of ops onto a snapshot.

### P13-S04 — Markers as OT-aware

- Pre: P13-S01
- Files: `packages/engine/src/model/markercollection.ts` (modify)
- AC: marker mutations participate in OT through MarkerOperation; marker positions transform through every op; `affectsData` markers survive round-trip in the data pipeline.

### P13-S05 — Awareness protocol

- Pre: P13-S03
- Files: `packages/collaboration-core/src/awareness/**`
- AC: lightweight presence protocol over the same WebSocket; cursor positions, selection ranges, user metadata; transient (not persisted).

### P13-S06 — Collab client (`@editor-clone/collaboration-core`)

- Pre: P13-S05
- Files: `packages/collaboration-core/src/client/**`
- Deps: `reconnecting-websocket@^4`, `nanoid@^5`
- AC: maintains `baseVersion` + pending queue; transforms ack'd ops; reconnects with state catch-up; emits `connectionState` observable.

### P13-S07 — Collab server (`servers/collaboration-server`)

- Pre: P13-S06
- Files: `servers/collaboration-server/**`
- Deps: `fastify@^5`, `@fastify/websocket@^11`, `pino@^9`
- AC: in-memory `DocumentSession` per document; OT transform pipeline; periodic snapshot to `postgres` (via the integrator's adapter — we provide an interface, not a Postgres driver); handles disconnect, replay, conflict.

### P13-S08 — Cloud Services Client (auth integration)

- Pre: P13-S07
- Files: `packages/cloud-services-client/**`
- AC: token-based auth; integrator's backend issues JWTs; client refreshes; protocol-level multiplexing over single WS.

---

## Phase 14 — Real-time Collaboration (6 slices)

### P14-S01 — Real-time Collaborative Editing (Co-Authoring)

- Pre: P13-S08
- Files: `packages/real-time-collaboration/**`
- AC: two browsers editing the same document see each other's changes in < 100ms p95 over localhost; remote cursors render with user name + color.

### P14-S02 — Real-time Comments

- Pre: P14-S01
- Files: `packages/comments/**`
- AC: comments anchored as `comment:<thread-id>` markers; sidebar UI lists threads; reply, resolve; round-trip via `comment-start`/`comment-end` tags in HTML.

### P14-S03 — Real-time Track Changes (Suggestion Mode)

- Pre: P14-S02
- Files: `packages/track-changes/**`
- AC: enabling Suggestion Mode means edits produce Suggestion markers instead of direct mutations; accept/reject UI; conflict resolution when two users suggest on overlapping ranges.

### P14-S04 — Real-time Revision History

- Pre: P14-S03
- Files: `packages/revision-history/**`
- AC: named revisions (manual or automatic via configurable trigger); diff view between any two revisions; restore.

### P14-S05 — Mentions integrate with collaboration

- Pre: P14-S02
- Files: `packages/mention/src/collab/**` (extension)
- AC: mentioning a user notifies them via the comment thread mechanism (an integrator hook).

### P14-S06 — Async (non-real-time) collaboration mode

- Pre: P14-S04
- Files: `packages/collaboration-core/src/async/**`
- AC: same Comment/Track Changes/Revision History features work without a live server, persisted to the document's serialized form; merge happens on next document load.

---

## Phase 15 — File Management (4 slices)

### P15-S01 — Base64 Upload Adapter

- Pre: P6-S02
- Files: `packages/upload-adapter-base64/**`
- AC: encodes images as base64 in the saved HTML; simplest, no server required. Conflict with all other upload adapters.

### P15-S02 — Simple Upload Adapter

- Pre: P6-S02
- Files: `packages/upload-adapter-simple/**`
- AC: configurable upload URL; sends as `multipart/form-data`; expects JSON `{ default: url, ...sizes }` response. Conflict with Base64.

### P15-S03 — Asset Manager (CKBox-like)

- Pre: P6-S02
- Files: `packages/asset-manager/**`, `servers/asset-server/**`
- AC: in-editor browsing of uploaded assets; categories, search, upload; responsive image variants; backed by our own `asset-server` reference implementation.
- Notes: huge slice; consider splitting in practice.

### P15-S04 — Uploadcare-style adapter (third-party integration shape)

- Pre: P6-S02
- Files: `packages/upload-adapter-uploadcare-like/**`
- AC: defines the abstract shape for third-party asset providers (file picker, transformations, CDN URL generation); reference implementation against a configurable HTTP API. Conflict with Base64 and Simple.

---

## Phase 16 — Export & Import (4 slices)

### P16-S01 — Export to Word (.docx)

- Pre: P14-S06
- Files: `servers/export-server/word/**`, `packages/export-word/**` (client adapter)
- Deps: `docx@^9` (server-side, MIT)
- AC: client sends a serialized document to the export server; server returns a .docx; fidelity tests cover bold/italic/lists/tables/images.

### P16-S02 — Export to PDF

- Pre: P16-S01
- Files: `servers/export-server/pdf/**`, `packages/export-pdf/**`
- Deps: `pdfkit@^0.15`, `pdf-lib@^1` (server-side, MIT)
- AC: server renders the document to PDF; fidelity tests cover all features; configurable page size, margins, header/footer.

### P16-S03 — Import from Word (.docx)

- Pre: P16-S01
- Files: `servers/import-server/word/**`, `packages/import-word/**`
- Deps: `mammoth@^1` (server-side, BSD-2-Clause)
- AC: server parses .docx and returns HTML; client `setData()`s it; round-trip fidelity tests against the corpus used for Paste from Office.

### P16-S04 — Export with Inline Styles (for email)

- Pre: P12-S04
- Files: `packages/export-word/src/inline-styles/**` (and a generic helper applicable to HTML output)
- AC: applies CSS stylesheets directly to elements as `style="..."` attributes; useful for email templates.

---

## Phase 17 — AI features (6 slices)

### P17-S01 — AI Provider Abstraction (`@editor-clone/ai-core`)

- Pre: P14-S06
- Files: `packages/ai-core/**`
- AC: an `AiProvider` interface with `generate(prompt, options): AsyncIterable<TextChunk>`; configurable backends (OpenAI-like, Anthropic-like, local LLM via OpenAI-compatible API); auth handled by the integrator via a token callback; rate limiting hooks.
- Notes: NO provider-specific code shipped with this package; the user wires their own gateway. We do ship a `servers/ai-gateway` reference implementation that proxies to OpenAI-compatible APIs.

### P17-S02 — AI Quick Actions

- Pre: P17-S01
- Files: `packages/ai-quick-actions/**`
- AC: selection-anchored balloon with predefined actions (Simplify, Shorten, Expand, Fix Grammar, Translate to X, etc.); streams replacement text into the editor with diff visualization.

### P17-S03 — AI Chat

- Pre: P17-S01
- Files: `packages/ai-chat/**`
- AC: sidebar panel with multi-turn dialogue; context window includes editor content; insert AI responses at caret; configurable system prompt.

### P17-S04 — AI Chat Shortcuts

- Pre: P17-S03
- Files: `packages/ai-chat/src/shortcuts/**`
- AC: configurable shortcut buttons displayed before the first chat message (e.g., "Outline this", "Improve clarity", "Translate"); each shortcut launches a templated prompt.

### P17-S05 — AI Review

- Pre: P17-S03, P14-S02
- Files: `packages/ai-review/**`
- AC: AI scans the document for grammar, style, clarity issues; surfaces inline as suggestions via the Track Changes / Comments infrastructure (Phase 14); per-suggestion accept/reject.

### P17-S06 — AI Translate

- Pre: P17-S03
- Files: `packages/ai-translate/**`
- AC: translates the entire document or selection to a target language; preview as suggestions before commit; preserves formatting and structure.

---

## Phase 18 — Advanced Editing Ergonomics (8 slices)

**Goal**: Fill the editor-interaction gaps exposed by Tiptap/ProseMirror/Editor.js/XNote-style surfaces: caret placement around widgets, block handles, block movement, collapsible sections, admonitions, and invisible characters. This phase is intentionally before ecosystem adapters because every adapter should inherit the same model/view/selection semantics.

### P18-S01 — Hard Break + Soft Line Break

- Pre: P12-S04
- Files: `packages/hard-break/**`, `packages/enter/src/**`
- Locked: existing paragraph / enter public APIs unless API Extractor review approves an additive export.
- Deps: none
- Spec: `specs/phase-18/hard-break.md`
- AC: Shift+Enter inserts a model `hardBreak` inline object and downcasts to `<br>`; normal Enter remains block split; hard breaks round-trip through HTML, Markdown, copy/paste, undo/redo, and IME composition boundaries.
- Notes: this must not regress table-cell Enter behavior or code-block newline behavior.

### P18-S02 — Gap Cursor + Widget-Side Caret Landing

- Pre: P18-S01, P5-S08, P6-S09, P11-S03
- Files: `packages/gap-cursor/**`, `packages/engine/src/view/**`, `packages/widget/**`
- Locked: model Operation serialization formats from P13 if already started.
- Deps: none
- Spec: `specs/phase-18/gap-cursor.md`
- AC: caret can land before/after block objects and otherwise uneditable widgets; arrow keys traverse paragraph ↔ table/image/media/page-break boundaries predictably; click targets near widgets map to stable model positions; browser smoke covers table→image→media adjacency.
- Notes: high-risk selection slice. Add visual probes and Playwright tests before implementation.

### P18-S03 — Placeholder + Trailing Node

- Pre: P18-S02
- Files: `packages/placeholder/**`, `packages/trailing-node/**`
- Deps: none
- Spec: `specs/phase-18/placeholder-trailing-node.md`
- AC: placeholder text appears only when configured blocks are empty; it never serializes into data; a trailing paragraph is kept after terminal block widgets so users can always continue typing; undo/redo and paste cannot leave the document without an editable landing block.

### P18-S04 — Drag Handle + Block Selection

- Pre: P18-S03
- Files: `packages/drag-handle/**`, `packages/block-selection/**`, `packages/widget/**`
- Deps: none
- Spec: `specs/phase-18/drag-handle-block-selection.md`
- AC: hover/selectable block handle for paragraphs, headings, lists, tables, images, media, code blocks, details, and admonitions; click selects block; keyboard can select previous/next block; selected blocks expose copy/cut/delete commands.
- Notes: must integrate with SelectAll and table-cell selection without competing marker classes.

### P18-S05 — Block Reorder (Drag/Drop + Keyboard Move)

- Pre: P18-S04, P7-S04
- Files: `packages/block-reorder/**`, `packages/clipboard/src/dragdrop/**`
- Deps: none
- Spec: `specs/phase-18/block-reorder.md`
- AC: selected blocks can be moved by drag/drop and Alt+ArrowUp/Down; multi-block move preserves nested content and markers; moving a table/image/list around paragraphs keeps valid schema; operation history produces one undo step per reorder.

### P18-S06 — Details / Collapsible Sections

- Pre: P18-S05
- Files: `packages/details/**`
- Deps: none
- Spec: `specs/phase-18/details.md`
- AC: model elements `details`, `detailsSummary`, and `detailsContent`; toolbar insertion; summary is required and editable; collapse state is editing-only unless explicitly configured to serialize; round-trip `<details><summary>...</summary>...</details>`.

### P18-S07 — Admonitions / Warning / Callout Blocks

- Pre: P18-S06, P2-S08
- Files: `packages/admonition/**`, `packages/style/src/**`
- Deps: none
- Spec: `specs/phase-18/admonition.md`
- AC: semantic block variants (`note`, `tip`, `warning`, `danger`, `info`) with configurable titles and icons; round-trip via classes and `data-admonition-type`; Markdown export/import maps to fenced admonition syntax when Markdown processor is enabled.
- Notes: this is not just a CSS style; it owns model semantics so comments/track-changes can anchor inside it.

### P18-S08 — Invisible Characters

- Pre: P18-S01
- Files: `packages/invisible-characters/**`
- Deps: none
- Spec: `specs/phase-18/invisible-characters.md`
- AC: toggle shows spaces, hard breaks, paragraph marks, tabs if present, and zero-width markers using non-serializing overlays; must not affect selection offsets or copied data.

---

## Phase 19 — Technical Writing & Rich Embeds (6 slices)

**Goal**: Add the technical-authoring surface seen in Quill/Tiptap/Milkdown-style editors: syntax-highlighted code, formulas, diagrams, code metadata, and richer embed cards.

### P19-S01 — Code Block Syntax Highlighting

- Pre: P11-S03
- Files: `packages/code-block/src/syntax/**`, `packages/code-block/src/**`
- Deps: reuse the MIT-licensed Prism adapter already owned by `@editor-clone/code-block`; do not add a second syntax-highlighting engine without a new license/review gate.
- Spec: `specs/phase-19/code-block-syntax.md`
- AC: language dropdown applies a model `language` attribute; editing view highlights without corrupting text offsets; data output remains semantic `<pre><code class="language-js">`; unsupported language falls back to plain text; browser smoke covers typing after highlighted spans.
- Notes: avoid direct DOM mutation inside the editable. Highlighting must be non-serializing decoration (for example CSS Highlight API ranges) so model/view/dom offsets stay stable.

### P19-S02 — Code Block Metadata (Title, Copy Button, Line Numbers)

- Pre: P19-S01
- Files: `packages/code-block/src/metadata/**`
- Deps: none
- Spec: `specs/phase-19/code-block-metadata.md`
- AC: optional title/caption, copy-code button, and line numbers; metadata never becomes editable code text; copy exports only code unless configured otherwise; round-trip title through `data-code-title`.

### P19-S03 — Formula / Mathematics

- Pre: P19-S01
- Files: `packages/math/**`
- Deps: `katex@^0.16` (MIT) unless the slice author proves a better permissive renderer.
- Spec: `specs/phase-19/math.md`
- AC: inline formula and block formula model elements; source editor for TeX; editing view renders preview; invalid TeX shows a recoverable error state; HTML output carries the TeX source and rendered fallback; Markdown maps to `$...$` / `$$...$$`.

### P19-S04 — Diagram Block

- Pre: P19-S03
- Files: `packages/diagram/**`
- Deps: optional renderer adapter only; core package must work with a user-supplied renderer function.
- Spec: `specs/phase-19/diagram.md`
- AC: stores diagram language + source text; default editing view shows a source/preview split; renderer is injectable; output preserves source in a safe `<pre data-diagram-language="...">` fallback; no network renderer is built in.

### P19-S05 — Audio Embed

- Pre: P11-S01
- Files: `packages/media-embed/src/audio/**`
- Deps: none
- Spec: `specs/phase-19/audio-embed.md`
- AC: insert audio URLs and uploaded audio asset references; editing view uses a controlled `<audio>` wrapper; data output is configurable between semantic `<audio controls>` and provider embed.

### P19-S06 — Rich Embed Cards

- Pre: P19-S05, P4-S01
- Files: `packages/rich-embed-card/**`
- Deps: none in the editor package; optional server reference may use permissive metadata parsers after legal review.
- Spec: `specs/phase-19/rich-embed-card.md`
- AC: pasted URL can become a card with title/description/image/provider; metadata resolver is integrator-supplied; card degrades to a normal link when metadata is missing; sanitizer blocks scriptable card content.

---

## Phase 20 — Contextual UI, Command Surfaces, and Accessibility (6 slices)

**Goal**: Move beyond a single static toolbar. Add floating toolbars, block toolbars, contextual widget toolbars, command palette, localization, and formal keyboard/accessibility coverage.

### P20-S01 — Floating / Bubble Inline Toolbar

- Pre: P18-S04
- Files: `packages/floating-toolbar/**`, `packages/ui/src/**`
- Deps: none
- Spec: `specs/phase-20/floating-toolbar.md`
- AC: selection-anchored toolbar for inline formatting; collision-aware positioning; keyboard reachable; closes on Escape; does not steal focus from IME composition.

### P20-S02 — Block Toolbar / Left Rail

- Pre: P20-S01, P18-S04
- Files: `packages/block-toolbar/**`
- Deps: none
- Spec: `specs/phase-20/block-toolbar.md`
- AC: hover/focus rail beside current block; convert block type, duplicate, delete, move, copy link to block; integrates with drag handle and block selection.

### P20-S03 — Contextual Widget Toolbars

- Pre: P20-S02, P5-S08, P6-S09, P11-S03
- Files: `packages/contextual-toolbar/**`, `packages/table/src/**`, `packages/image/src/**`, `packages/media-embed/src/**`
- Deps: none
- Spec: `specs/phase-20/contextual-toolbar.md`
- AC: table/image/media/details/math widgets expose local toolbars when selected; toolbar buttons reflect command enabled state; focus returns to the selected widget or caret after action.

### P20-S04 — Command Palette

- Pre: P9-S09, P20-S03
- Files: `packages/command-palette/**`
- Deps: none
- Spec: `specs/phase-20/command-palette.md`
- AC: Cmd/Ctrl+K opens searchable command palette; commands include toolbar actions, insertions, block conversions, navigation, and registered plugin actions; plugins can contribute commands with keywords and feature flags.

### P20-S05 — UI Internationalization and RTL UI Shell

- Pre: P20-S04, P12-S01
- Files: `packages/ui/src/i18n/**`, `packages/core/src/locale/**`
- Deps: none
- Spec: `specs/phase-20/ui-i18n-rtl.md`
- AC: user-facing labels come from a message catalog; locale can be configured at editor creation; toolbar and panels support RTL UI direction independently from content direction; tests cover English + zh-CN fixture catalogs.

### P20-S06 — Accessibility and Keyboard Matrix

- Pre: P20-S05
- Files: `packages/accessibility/**`, `apps/e2e/tests/p20-accessibility.spec.ts`
- Deps: optional `axe-core@^4` (MPL-2.0 is file-level copyleft; only include after legal review) or a homegrown checks-only harness.
- Spec: `specs/phase-20/accessibility-keyboard.md`
- AC: documented keyboard matrix for every toolbar/dialog/widget; roving tabindex in toolbar groups; ARIA labels for all icon-only controls; Playwright verifies keyboard-only access to P0-P20 features.
- Notes: if `axe-core` is rejected by legal review, implement the acceptance checks directly without the dependency.

---

## Phase 21 — Headless Runtime and Host Framework Adapters (5 slices)

**Goal**: Keep the Reference Editor-like engine/editor architecture, but expose it in a headless and framework-friendly way like modern permissive editors do. These adapters must wrap our public APIs only; no duplicate editor engines.

### P21-S01 — Headless Editor Runtime

- Pre: P20-S06
- Files: `packages/headless-editor/**`
- Deps: none
- Spec: `specs/phase-21/headless-editor.md`
- AC: create an editor without ClassicEditor UI; expose commands, model, data pipeline, conversion, and event subscriptions; host app provides rendering/editable mount points; no toolbar dependency.

### P21-S02 — React Adapter

- Pre: P21-S01
- Files: `packages/react/**`, `examples/react-basic/**`
- Deps: `react@^19`, `react-dom@^19` as peer dependencies only.
- Spec: `specs/phase-21/react-adapter.md`
- AC: React component mounts headless editor, exposes hooks for editor instance, selection state, command state, and content changes; unmount destroys editor; example app passes browser smoke.

### P21-S03 — Vue Adapter

- Pre: P21-S01
- Files: `packages/vue/**`, `examples/vue-basic/**`
- Deps: `vue@^3` as peer dependency only.
- Spec: `specs/phase-21/vue-adapter.md`
- AC: Vue component/composables mirror React adapter capabilities; no shared mutable singleton state; example app passes browser smoke.

### P21-S04 — Static / Server Renderer

- Pre: P21-S01
- Files: `packages/static-renderer/**`
- Deps: none
- Spec: `specs/phase-21/static-renderer.md`
- AC: render model/data to safe HTML without a live contenteditable view; suitable for Node and edge runtimes; produces deterministic output for fixtures; can render widgets using integrator-provided renderers.

### P21-S05 — JSON Document Format

- Pre: P21-S04, P13-S03
- Files: `packages/json-data/**`, `packages/engine/src/dataprocessor/**`
- Deps: none
- Spec: `specs/phase-21/json-document-format.md`
- AC: stable versioned JSON document format separate from HTML; imports/exports all P0-P21 model elements and attributes; schema validation rejects unknown unsafe shapes with recoverable errors.

---

## Phase 22 — QA Automation, Compatibility, and Runtime Observability (5 slices)

**Goal**: Stop relying on manual "乱点" validation. Promote the existing browser smoke culture into a full compatibility and regression harness for everything through P21.

### P22-S01 — Phase-Level Browser Smoke Expansion

- Pre: P21-S05
- Files: `apps/e2e/tests/p12-smoke.spec.ts` through `apps/e2e/tests/p21-smoke.spec.ts`, `apps/e2e/tests/helpers/**`
- Deps: none
- Spec: `specs/phase-22/phase-smoke-expansion.md`
- AC: every phase P12-P21 has a smoke file with 5-15 realistic user flows; `pnpm test:browser` runs all implemented phase smoke tests; no happy-path-only downgrades.

### P22-S02 — Visual Regression Baselines

- Pre: P22-S01
- Files: `apps/e2e/tests/p-visual-regression.spec.ts`, `apps/e2e/visual-baselines/**`
- Deps: Playwright built-in screenshot assertions.
- Spec: `specs/phase-22/visual-regression.md`
- AC: visual baselines cover toolbar, inline styles, lists, tables, images, media, comments, track changes, floating toolbar, block toolbar, math, details, and RTL; failures attach diff artifacts.

### P22-S03 — Browser Monkey / Property Fuzz Runner

- Pre: P22-S01
- Files: `apps/e2e/tests/p-monkey.spec.ts`, `tests/fuzz/editor-monkey.test.ts`
- Deps: existing `fast-check`.
- Spec: `specs/phase-22/browser-monkey.md`
- AC: random action sequences combine typing, IME-safe text, toolbar commands, paste/drop, selection changes, undo/redo, table actions, image/media insertion, comments, and track changes; invariant checks assert no console errors, valid model tree, valid serialized HTML/JSON, and stable selection.

### P22-S04 — Performance Benchmarks

- Pre: P22-S03
- Files: `benchmarks/**`, `tools/scripts/perf-gate.mjs`
- Deps: none unless legal review approves a tiny benchmark helper.
- Spec: `specs/phase-22/performance-benchmarks.md`
- AC: repeatable local/CI benchmark for typing latency, selection mapping, downcast, large paste, table merge/split, comments/track-changes marker density, and collaboration transform throughput; regression threshold is explicit and fail-closed for protected branches.

### P22-S05 — Runtime Diagnostics and Crash Reports

- Pre: P22-S04
- Files: `packages/diagnostics/**`, `packages/core/src/error/**`
- Deps: none
- Spec: `specs/phase-22/runtime-diagnostics.md`
- AC: optional diagnostics plugin captures command name, selection snapshot, model version, recent operations, and sanitized error context; never captures document text by default; exports a shareable JSON bug report for repro.

---

## Phase 23 — Editor Builder / Feature Configurator (7 slices)

**Goal**: Ship an interactive builder that lets an integrator choose editor features, see the editor update live, understand dependency/conflict/license/bundle-size impact, and export a reproducible configuration. This is the product-facing "build your own editor" layer on top of all prior packages, not a second editor runtime.

### P23-S01 — Feature Manifest Registry

- Pre: P22-S05
- Files: `packages/builder-manifest/**`, `packages/*/builder-manifest.ts`
- Deps: none
- Spec: `specs/phase-23/feature-manifest-registry.md`
- AC: every package can expose a typed manifest entry: feature id, display name, category, package import, plugin constructor, toolbar items, default config, dependencies, conflicts, premium/experimental flags, browser-test tags, bundle-size estimate, license metadata pointer, and documentation/spec links; manifests are generated into a single registry used by Builder and CI.
- Notes: this registry becomes the source of truth for feature selection; do not hard-code feature lists in the UI.

### P23-S02 — Dependency / Conflict Resolver

- Pre: P23-S01
- Files: `packages/builder-resolver/**`
- Deps: none
- Spec: `specs/phase-23/dependency-conflict-resolver.md`
- AC: selecting a feature auto-selects required dependencies; conflicts are explained with actionable choices; impossible configurations are rejected before preview; resolver outputs a stable `EditorBuildConfig` object and a human-readable decision trace.

### P23-S03 — Builder UI Shell

- Pre: P23-S02
- Files: `apps/editor-builder/**`, `packages/builder-ui/**`
- Deps: none beyond workspace UI packages unless legal review approves a UI helper.
- Spec: `specs/phase-23/builder-ui-shell.md`
- AC: searchable feature tree with categories (Core, Inline, Blocks, Lists, Tables, Images, Clipboard, HTML/Markdown, Productivity, Page, Media, Collaboration, Files, Export/Import, AI, Ergonomics, Technical Writing, UI, Adapters, QA); supports presets, diff from preset, select all in category, and disabled-state explanations.

### P23-S04 — Live Preview Sandbox

- Pre: P23-S03, P21-S01
- Files: `apps/editor-builder/src/preview/**`, `packages/builder-preview/**`
- Deps: none
- Spec: `specs/phase-23/live-preview-sandbox.md`
- AC: changing feature selection rebuilds a live preview editor without page reload; preview preserves sample content when schema-compatible and gives a clear migration warning when not; preview can load sample docs for email, article, table-heavy, image-heavy, collaboration mock, technical-writing, and minimal modes.
- Notes: isolate preview failures so a bad feature combination does not crash the whole builder app.

### P23-S05 — Config / Code Export

- Pre: P23-S04
- Files: `packages/builder-export/**`, `apps/editor-builder/src/export/**`
- Deps: none
- Spec: `specs/phase-23/config-code-export.md`
- AC: exports TypeScript imports, plugin array, toolbar config, feature-specific config, package install list, CSS import list, and JSON build config; generated code is formatted, copyable, and has a smoke test that imports it in an example app.

### P23-S06 — Build Analysis Panel

- Pre: P23-S05
- Files: `packages/builder-analysis/**`, `tools/scripts/builder-analyze.mjs`
- Deps: none unless legal review approves a bundle analyzer.
- Spec: `specs/phase-23/build-analysis.md`
- AC: builder shows approximate bundle-size impact, license/dependency summary, feature count, testing coverage tags, known conflicts, and unsupported-browser warnings; CI can generate the same analysis as JSON for release notes.

### P23-S07 — Presets, Sharing, and Regression Harness

- Pre: P23-S06
- Files: `apps/editor-builder/src/presets/**`, `apps/e2e/tests/p23-builder.spec.ts`
- Deps: none
- Spec: `specs/phase-23/presets-sharing-regression.md`
- AC: built-in presets include Minimal, Classic, Blog, Email, Docs, Technical Writing, Collaboration, Media-heavy, Full Featured, and AI-assisted; selected config can be shared via URL-safe encoded state; Playwright tests cover selecting presets, toggling features, resolver errors, live preview typing, config export, and reload from shared URL.

---

## How to use this document

1. **Before starting a new phase**, read the relevant chapter(s) of `Editor-Clone-Architecture.md` and follow the meta-guide in `PROMPT-MANUAL.md` §6 to write the actual prompt bodies for each slice.

2. **Per slice**, copy that slice's record from this file into a working scratch file, expand it into the full template from `PROMPT-MANUAL.md` §3, paste the compliance preamble from §5.1, and run.

3. **Track progress** by checking off "Status" items on each slice in this file as PRs land.

4. **Adjust pre-conditions** if you discover a true dependency we missed; do not skip slices.

5. **Update file scopes** if a slice's actual file set differs from the skeleton's prediction (the skeleton's `Files:` is advisory; the slice's actual prompt body locks it).

6. **Reassess after every phase** whether the next phase's skeletons need refinement based on what you actually built.
