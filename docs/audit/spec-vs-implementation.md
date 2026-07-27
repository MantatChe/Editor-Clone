<!-- SPDX-License-Identifier: MIT -->

# Spec vs Implementation Audit

_Generated: 2026-06-21 — by `tools/scripts/audit-feature-coverage.mjs`_

## Compliance

This audit was produced **without reading any reference rich-text editor source**. The
expected-feature checklist below is composed of public, marketing-level
feature names that already appear in this repo's own README roadmap and
PROMPT-MANUAL. The document is an **internal backlog input**; it MUST NOT
be promoted into `specs/`, because that would feed clean-room implementers
a derivative reference. See `docs/legal/LICENSE-POLICY.md` §6 and README
hard rule #3.

## Tier legend

Tiers use **intra-repo evidence only** (LOC, test cases, test:src ratio,
`NotYetImplementedError` / TODO density). Sub-feature checkmarks (if any)
are subjective reviewer notes, not test-derived.

| Tier | Meaning                                                                                                                                                                                                                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟩   | Dense — ≥100 tests AND test:src LOC ≥ 0.5 AND no not-implemented flags                                                                                                                                                           |
| 🟧   | Partial — exists with reasonable surface, but test density or completeness gaps                                                                                                                                                  |
| 🟦   | **Logic-dense, needs human review** — ≥1000 src LOC, ≥10 tests, but test:src < 0.3. Likely a "lots of pure logic, concise tests" package the density rule penalizes unfairly. See `docs/audit/per-package/<pkg>.md` for verdict. |
| 🟥   | Thin — <300 src LOC OR <10 tests OR test:src LOC < 0.3, AND not flagged as logic-dense                                                                                                                                           |
| ⬜   | Package does not exist in `packages/`                                                                                                                                                                                            |

## Headline

- Packages: **109**
- Source files: **1147** / Source LOC: **101,256**
- Test cases: **1,714** / Test LOC: **37,824**
- Repo-wide test:src LOC ratio: **0.37**
- `NotYetImplementedError` sites: **3**
- `throw new Error('Not implemented…')` sites: **0**
- Files with TODO/FIXME/XXX/HACK: **5**

## Core engine & runtime (P0)

| Tier | Package     | src files | src LOC | exports | tests | test:src | flags                                             | expected sub-features                                                                                                                                                       |
| ---- | ----------- | --------: | ------: | ------: | ----: | -------: | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟧   | `engine`    |       111 |  15,180 |     343 |   492 |     0.66 | 3 NotYetImplementedError sites; 1 TODO/FIXME file | Model tree, View tree, DataController, EditingController, DomConverter, Conversion (up/downcast), Schema, Differ, OT transform matrix, LiveRange/Marker, History/Undo basis |
| 🟧   | `core`      |        16 |   1,423 |      54 |    49 |     0.72 | —                                                 | Editor base, Plugin protocol, Command base, Keystrokes, Config                                                                                                              |
| 🟧   | `utils`     |        16 |     990 |      48 |    69 |     0.91 | —                                                 | Emitter/Observable, Errors, Diff, Locale/i18n                                                                                                                               |
| 🟧   | `ui`        |        24 |   2,905 |      90 |    48 |     0.31 | —                                                 | View base, Toolbar, Dropdown, Button, Balloon panel, Dialog, Focus tracker                                                                                                  |
| 🟥   | `widget`    |         9 |     544 |      45 |     6 |     0.25 | —                                                 | Widget mark, Widget toolbar, TypeAround, Selection over widget                                                                                                              |
| 🟥   | `enter`     |         2 |      70 |       2 |     6 |     2.23 | —                                                 | Enter command, Shift+Enter                                                                                                                                                  |
| 🟧   | `typing`    |         5 |   1,244 |      21 |    36 |     0.86 | —                                                 | Insert text, Delete (char/word), IME composition, Input observer integration                                                                                                |
| 🟥   | `undo`      |         7 |     329 |      12 |     8 |     0.64 | —                                                 | Undo command, Redo command, Batch grouping                                                                                                                                  |
| 🟧   | `paragraph` |         8 |     501 |      20 |    14 |     0.53 | —                                                 | Paragraph element, Schema entry, Conversion                                                                                                                                 |

## Editor types

| Tier | Package           | src files | src LOC | exports | tests | test:src | flags   | expected sub-features                                         |
| ---- | ----------------- | --------: | ------: | ------: | ----: | -------: | ------- | ------------------------------------------------------------- |
| 🟧   | `classic-editor`  |         8 |     620 |      21 |    42 |      1.4 | —       | Toolbar above, Editable area                                  |
| 🟥   | `headless-editor` |         2 |     421 |      14 |     5 |     0.29 | —       | No DOM mount, API-only ops                                    |
| 🟥   | `static-renderer` |         2 |      46 |       5 |     3 |     0.85 | —       | HTML render w/o editing                                       |
| ⬜   | _(not packaged)_  |         – |       – |       – |     – |        – | missing | InlineEditor, BalloonEditor, DecoupledEditor, MultiRootEditor |

## Text formatting (P1)

| Tier | Package         | src files | src LOC | exports | tests | test:src | flags              | expected sub-features                                                |
| ---- | --------------- | --------: | ------: | ------: | ----: | -------: | ------------------ | -------------------------------------------------------------------- |
| 🟩   | `basic-styles`  |        44 |   2,722 |     106 |   139 |     0.95 | 4 TODO/FIXME files | Bold, Italic, Underline, Strikethrough, Code, Subscript, Superscript |
| 🟧   | `font`          |        15 |     836 |      53 |    13 |     0.38 | —                  | Font family, Font size, Font color, Font background color            |
| 🟧   | `color`         |        15 |     983 |      59 |    14 |     0.33 | —                  | Picker palette, Recently used                                        |
| 🟧   | `highlight`     |         5 |     408 |      27 |    12 |     0.69 | —                  | Marker, Pen colors                                                   |
| 🟥   | `remove-format` |         6 |     170 |      10 |     6 |     1.36 | —                  | Strip inline format                                                  |

## Block formatting (P2)

| Tier | Package           | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                                      |
| ---- | ----------------- | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| 🟥   | `heading`         |         7 |     433 |      19 |     6 |     0.39 | —                                                                    | H1-H6, Configurable levels                                 |
| 🟥   | `block-quote`     |         7 |     438 |      18 |     7 |     0.37 | —                                                                    | Toggle blockquote                                          |
| 🟥   | `horizontal-line` |         7 |     203 |      12 |     5 |     0.59 | —                                                                    | Insert hr                                                  |
| 🟦   | `code-block`      |        18 |   1,872 |      71 |    14 |     0.13 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Toggle code block, Language picker, Syntax highlight (P19) |
| 🟥   | `alignment`       |         9 |     528 |      25 |     8 |     0.29 | —                                                                    | Left/Center/Right/Justify                                  |
| 🟥   | `indent`          |         9 |     441 |      25 |     7 |     0.32 | —                                                                    | Block indent/outdent, List indent                          |
| 🟥   | `line-height`     |         9 |     545 |      25 |     7 |     0.27 | —                                                                    | Per-block line height                                      |
| 🟥   | `style`           |        11 |     671 |      39 |     8 |     0.25 | —                                                                    | Named block/inline styles                                  |

## Lists (P3)

| Tier | Package            | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                         |
| ---- | ------------------ | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | --------------------------------------------- |
| 🟦   | `list`             |        11 |   1,146 |      48 |    10 |     0.17 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Bulleted, Numbered, Nested, Multi-block items |
| 🟦   | `list-properties`  |        16 |   1,009 |      60 |    12 |     0.21 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Bullet style, Numbered start, Reversed        |
| 🟥   | `multi-level-list` |         7 |     364 |      17 |     6 |     0.38 | —                                                                    | Legal numbering, Roman/letter levels          |
| 🟥   | `todo-list`        |         8 |     706 |      19 |     5 |      0.2 | —                                                                    | Checkbox items, Toggle done                   |

## Links & bookmarks (P4)

| Tier | Package    | src files | src LOC | exports | tests | test:src | flags | expected sub-features                                        |
| ---- | ---------- | --------: | ------: | ------: | ----: | -------: | ----- | ------------------------------------------------------------ |
| 🟥   | `link`     |        12 |   1,378 |      54 |     7 |     0.11 | —     | Link command, Edit/unlink, AutoLink, Decorators (target/rel) |
| 🟥   | `bookmark` |         8 |     415 |      19 |     4 |      0.2 | —     | Insert anchor, Edit/remove                                   |

## Tables (P5)

| Tier | Package | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                                                                                                                                                                                                                                      |
| ---- | ------- | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟦   | `table` |        10 |   2,503 |     103 |    22 |     0.27 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Insert table, Add/remove row/col, Cell selection (multi-cell), Merge/split cells, Table toolbar, Cell properties (border/bg/align), Table properties (alignment/width/border), Column resize, Caption, Layout vs semantic tables, Paste from Office tables |

## Images (P6)

| Tier | Package          | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                                            |
| ---- | ---------------- | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 🟦   | `image`          |        34 |   2,727 |     120 |    29 |     0.22 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Block image, Inline image, Insert via URL, Alt text, Link image  |
| 🟥   | `image-caption`  |        10 |     338 |      20 |     5 |     0.43 | —                                                                    | Toggle caption, Editable caption                                 |
| 🟧   | `image-resize`   |        10 |     880 |      49 |    20 |     0.47 | —                                                                    | Handle resize, Style presets (50/75/100%)                        |
| 🟥   | `image-style`    |        10 |     572 |      30 |     5 |     0.25 | —                                                                    | Align styles, Side image                                         |
| ⬜   | _(not packaged)_ |         – |       – |       – |     – |        – | missing                                                              | ImageUpload integration, PictureEditing (srcset), ImageOptimizer |

## Clipboard hardening (P7)

| Tier | Package             | src files | src LOC | exports | tests | test:src | flags   | expected sub-features                                            |
| ---- | ------------------- | --------: | ------: | ------: | ----: | -------: | ------- | ---------------------------------------------------------------- |
| 🟧   | `clipboard`         |        15 |     616 |      34 |    16 |     0.65 | —       | Cut/Copy/Paste pipeline, Plain text fallback                     |
| 🟧   | `paste-from-office` |        17 |     368 |      32 |    14 |     0.63 | —       | Word docs normalization, Google Docs normalization, Excel tables |
| ⬜   | _(not packaged)_    |         – |       – |       – |     – |        – | missing | Paste from Markdown, Drag & drop blocks, Drag handle in toolbar  |

## HTML / Markdown I/O (P8)

| Tier | Package                | src files | src LOC | exports | tests | test:src | flags | expected sub-features                                                           |
| ---- | ---------------------- | --------: | ------: | ------: | ----: | -------: | ----- | ------------------------------------------------------------------------------- |
| 🟥   | `general-html-support` |         8 |     198 |      20 |     4 |     0.38 | —     | Allow attributes, Allow styles, Allow classes, Disallow rules, Schema extension |
| 🟥   | `html-embed`           |         9 |     472 |      26 |     5 |     0.21 | —     | Raw HTML widget, Preview render                                                 |
| 🟥   | `html-comment`         |         5 |     176 |      10 |     3 |     0.52 | —     | Preserve comments through round trip                                            |
| 🟥   | `source-editing`       |        19 |     761 |      41 |     9 |     0.24 | —     | Toggle raw HTML view, Round-trip safety                                         |
| 🟥   | `full-page-html`       |         8 |     214 |      18 |     9 |     0.66 | —     | <html>/<head> round trip, Doctype preserve                                      |
| 🟥   | `markdown-gfm`         |         7 |     581 |      15 |    13 |     0.23 | —     | Markdown in, Markdown out, GFM tables/strike/task                               |

## Productivity (P9)

| Tier | Package               | src files | src LOC | exports | tests | test:src | flags   | expected sub-features                                            |
| ---- | --------------------- | --------: | ------: | ------: | ----: | -------: | ------- | ---------------------------------------------------------------- |
| 🟥   | `find-and-replace`    |        10 |     808 |      32 |     7 |     0.17 | —       | Find, Replace, Replace all, Regex/Match case                     |
| 🟥   | `show-blocks`         |         9 |     264 |      18 |     3 |     0.36 | —       | Block outline overlay                                            |
| 🟥   | `autoformat`          |         6 |     371 |      22 |     7 |     0.41 | —       | Markdown shortcuts (\*\* \_ # > etc.)                            |
| 🟥   | `special-characters`  |         8 |     410 |      22 |     4 |     0.24 | —       | Insert character, Grouped categories                             |
| 🟥   | `emoji`               |        11 |     732 |      33 |     6 |     0.15 | —       | Picker, Skin tone, :keyword:                                     |
| 🟥   | `auto-text-transform` |         6 |     365 |      19 |     9 |      0.5 | —       | Smart quotes, En/em dash, (c) etc.                               |
| 🟥   | `mention`             |        12 |   1,012 |      53 |     7 |     0.18 | —       | @/# trigger, Async data feed                                     |
| 🟥   | `command-palette`     |         8 |     941 |      34 |     8 |     0.28 | —       | Cmd+K palette, Fuzzy search, Slash variant                       |
| ⬜   | _(not packaged)_      |         – |       – |       – |     – |        – | missing | Case change, Format painter, Merge fields, Templates, Fullscreen |

## Page management (P10)

| Tier | Package             | src files | src LOC | exports | tests | test:src | flags | expected sub-features                   |
| ---- | ------------------- | --------: | ------: | ------: | ----: | -------: | ----- | --------------------------------------- |
| 🟧   | `document-outline`  |        10 |     478 |      21 |    10 |     0.44 | —     | Headings panel, Jump-to-heading         |
| 🟥   | `table-of-contents` |        11 |     585 |      33 |     7 |     0.35 | —     | Insert ToC, Auto refresh                |
| 🟥   | `footnote`          |        10 |     592 |      34 |     6 |     0.27 | —     | Insert footnote, Renumber               |
| 🟥   | `page-break`        |         8 |     291 |      19 |     5 |     0.36 | —     | Insert page break, Render in pagination |
| 🟥   | `pagination`        |        10 |     568 |      30 |     9 |     0.28 | —     | Visual page boundaries, Page count      |
| 🟥   | `content-minimap`   |        10 |     563 |      26 |     7 |     0.23 | —     | Scroll minimap                          |

## Media embeds (P11)

| Tier | Package              | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                             |
| ---- | -------------------- | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | ------------------------------------------------- |
| 🟦   | `media-embed`        |        31 |   2,731 |     140 |    27 |     0.23 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Insert by URL, Provider whitelist, Preview render |
| 🟧   | `media-embed-resize` |         9 |     889 |      46 |    16 |     0.45 | —                                                                    | Resize handles                                    |
| 🟥   | `rich-embed-card`    |        10 |   1,323 |      63 |     9 |      0.2 | —                                                                    | Card layout, OpenGraph parse                      |

## Other features (P12)

| Tier | Package              | src files | src LOC | exports | tests | test:src | flags | expected sub-features                     |
| ---- | -------------------- | --------: | ------: | ------: | ----: | -------: | ----- | ----------------------------------------- |
| 🟥   | `text-part-language` |         9 |     700 |      41 |    10 |     0.28 | —     | lang attribute, BCP-47 picker             |
| 🟧   | `word-count`         |         5 |     393 |      16 |    11 |     0.38 | —     | Words, Characters, Update event           |
| 🟧   | `document-title`     |         9 |     439 |      24 |    12 |     0.48 | —     | Editable title, Schema separate from body |
| 🟧   | `email-helper`       |         9 |     557 |      31 |    10 |     0.33 | —     | Mailto recipe, Sanitize for email         |

## Collaboration (P13/P14)

| Tier | Package                   | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                                                 |
| ---- | ------------------------- | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 🟦   | `collaboration-core`      |        18 |   2,421 |     117 |    24 |     0.29 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Awareness protocol, Client transport, Snapshot replay, Async envelope |
| 🟥   | `real-time-collaboration` |         6 |     537 |      21 |     2 |      0.5 | —                                                                    | Co-author cursors, Selection broadcast, OT integration with engine    |
| 🟥   | `comments`                |        14 |   1,129 |      61 |     4 |     0.16 | —                                                                    | Inline comments, Comment thread UI, Resolve/reopen                    |
| 🟥   | `track-changes`           |        16 |   1,654 |      71 |     7 |     0.15 | —                                                                    | Suggest insertion, Suggest deletion, Accept/reject, Conflict resolve  |
| 🟥   | `revision-history`        |        12 |     967 |      45 |     5 |     0.17 | —                                                                    | Snapshot revisions, Diff view, Restore                                |
| 🟥   | `cloud-services-client`   |         6 |     637 |      27 |     8 |     0.54 | —                                                                    | Token broker, Channel multiplexing                                    |

## Upload & assets (P15)

| Tier | Package                          | src files | src LOC | exports | tests | test:src | flags | expected sub-features              |
| ---- | -------------------------------- | --------: | ------: | ------: | ----: | -------: | ----- | ---------------------------------- |
| 🟥   | `upload-adapter-base64`          |         5 |     212 |      14 |     5 |     0.52 | —     | Base64 inline                      |
| 🟥   | `upload-adapter-simple`          |         5 |     311 |      18 |     8 |     0.92 | —     | Multipart upload, Progress events  |
| 🟥   | `upload-adapter-uploadcare-like` |         9 |     662 |      40 |     6 |     0.29 | —     | Provider picker, Crop/edit         |
| 🟥   | `asset-manager`                  |        11 |     787 |      41 |     4 |     0.13 | —     | Browse uploaded, Re-insert, Search |

## Import / Export (P16)

| Tier | Package       | src files | src LOC | exports | tests | test:src | flags | expected sub-features                                                            |
| ---- | ------------- | --------: | ------: | ------: | ----: | -------: | ----- | -------------------------------------------------------------------------------- |
| 🟥   | `export-pdf`  |         5 |     273 |      20 |     4 |      0.4 | —     | HTML → PDF, Page size/margins, Headers/footers, Tables, Lists, Images, CJK fonts |
| 🟧   | `export-word` |        11 |     673 |      38 |    11 |     0.32 | —     | HTML → DOCX, Tables, Lists, Images, Comments/Track Changes                       |
| 🟥   | `import-word` |         5 |     256 |      19 |     4 |     0.51 | —     | DOCX → HTML, Tables, Lists, Inline styles, Comments preserve                     |

## AI assistance (P17)

| Tier | Package            | src files | src LOC | exports | tests | test:src | flags | expected sub-features                             |
| ---- | ------------------ | --------: | ------: | ------: | ----: | -------: | ----- | ------------------------------------------------- |
| 🟥   | `ai-core`          |         9 |     678 |      39 |     6 |     0.27 | —     | Provider abstraction, Streaming, Rate limit, Auth |
| 🟥   | `ai-quick-actions` |        12 |     920 |      37 |     6 |     0.22 | —     | Improve writing, Shorten, Lengthen, Custom prompt |
| 🟥   | `ai-chat`          |        17 |   1,122 |      59 |     7 |     0.22 | —     | Sidebar chat UI, Apply to editor, Shortcut        |
| 🟥   | `ai-review`        |        12 |     698 |      38 |     6 |     0.28 | —     | Comment-style suggestions, Apply fix              |
| 🟥   | `ai-translate`     |        13 |     713 |      43 |     7 |     0.34 | —     | Pick language, Preview before apply               |

## Advanced editing ergonomics (P18)

| Tier | Package                | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                     |
| ---- | ---------------------- | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | ----------------------------------------- |
| 🟥   | `hard-break`           |         7 |     285 |      13 |    10 |     0.81 | —                                                                    | Shift+Enter line break                    |
| 🟥   | `gap-cursor`           |         6 |     738 |      22 |     9 |     0.39 | —                                                                    | Cursor between blocks/widgets             |
| 🟥   | `placeholder`          |         5 |     259 |      18 |     7 |     0.52 | —                                                                    | Empty editor placeholder                  |
| 🟥   | `trailing-node`        |         4 |     174 |      11 |     8 |      0.9 | —                                                                    | Auto-append paragraph at end              |
| 🟧   | `block-selection`      |         7 |     845 |      48 |    11 |     0.31 | —                                                                    | Select whole block, Multi-block selection |
| 🟥   | `details`              |        10 |     831 |      41 |    11 |     0.24 | —                                                                    | Collapsible details/summary               |
| 🟦   | `admonition`           |        10 |   1,033 |      57 |    12 |     0.24 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Note/Warning/Tip blocks                   |
| 🟥   | `invisible-characters` |        10 |     602 |      26 |     5 |     0.24 | —                                                                    | Show pilcrow/space/tab                    |
| 🟥   | `drag-handle`          |         5 |     563 |      21 |     4 |      0.2 | —                                                                    | Drag block by handle                      |

## Technical writing (P19)

| Tier | Package      | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                       |
| ---- | ------------ | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | ------------------------------------------- |
| 🟦   | `code-block` |        18 |   1,872 |      71 |    14 |     0.13 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Syntax highlight, Language picker           |
| 🟥   | `math`       |         9 |     749 |      38 |     6 |     0.19 | —                                                                    | Inline math, Block math, LaTeX/KaTeX render |
| 🟥   | `diagram`    |         9 |     953 |      43 |     7 |     0.18 | —                                                                    | Mermaid/PlantUML insert, Render preview     |

## Contextual UI (P20)

| Tier | Package              | src files | src LOC | exports | tests | test:src | flags | expected sub-features                   |
| ---- | -------------------- | --------: | ------: | ------: | ----: | -------: | ----- | --------------------------------------- |
| 🟥   | `floating-toolbar`   |         7 |     562 |      26 |     8 |      0.5 | —     | Show on selection, Position vs viewport |
| 🟥   | `contextual-toolbar` |         6 |     691 |      28 |     7 |     0.37 | —     | Per-widget toolbar                      |
| 🟥   | `block-toolbar`      |         9 |   1,108 |      50 |     8 |     0.23 | —     | Per-block menu (left gutter)            |
| 🟥   | `command-palette`    |         8 |     941 |      34 |     8 |     0.28 | —     | (see Productivity)                      |

## Accessibility (P20)

| Tier | Package          | src files | src LOC | exports | tests | test:src | flags   | expected sub-features                                                                  |
| ---- | ---------------- | --------: | ------: | ------: | ----: | -------: | ------- | -------------------------------------------------------------------------------------- |
| 🟥   | `accessibility`  |         3 |     422 |      17 |     4 |     0.17 | —       | ARIA labels, Keyboard shortcut help dialog, High-contrast, Screen reader announcements |
| ⬜   | _(not packaged)_ |         – |       – |       – |     – |        – | missing | ATAG/WCAG conformance audit                                                            |

## Headless / host adapters (P21)

| Tier | Package           | src files | src LOC | exports | tests | test:src | flags   | expected sub-features                  |
| ---- | ----------------- | --------: | ------: | ------: | ----: | -------: | ------- | -------------------------------------- |
| 🟥   | `headless-editor` |         2 |     421 |      14 |     5 |     0.29 | —       | (see Editors)                          |
| 🟥   | `static-renderer` |         2 |      46 |       5 |     3 |     0.85 | —       | (see Editors)                          |
| 🟥   | `json-data`       |         2 |      92 |      11 |     2 |     0.54 | —       | Model ↔ JSON, JSON ↔ HTML              |
| 🟥   | `react`           |         3 |     315 |      19 |     3 |      0.8 | —       | <Editor /> component, Refs, Props sync |
| 🟥   | `vue`             |         5 |     738 |      32 |     3 |      0.3 | —       | <Editor /> component, v-model          |
| ⬜   | _(not packaged)_  |         – |       – |       – |     – |        – | missing | Angular adapter, Svelte adapter        |

## QA / Diagnostics (P22)

| Tier | Package       | src files | src LOC | exports | tests | test:src | flags | expected sub-features                 |
| ---- | ------------- | --------: | ------: | ------: | ----: | -------: | ----- | ------------------------------------- |
| 🟥   | `diagnostics` |         4 |     451 |      18 |     5 |     0.27 | —     | Runtime probes, Error reporting hooks |

## Editor builder (P23)

| Tier | Package            | src files | src LOC | exports | tests | test:src | flags                                                                | expected sub-features                      |
| ---- | ------------------ | --------: | ------: | ------: | ----: | -------: | -------------------------------------------------------------------- | ------------------------------------------ |
| 🟥   | `builder-manifest` |         8 |   6,244 |      39 |     7 |     0.02 | —                                                                    | Feature registry, Default presets          |
| 🟥   | `builder-resolver` |         3 |     613 |      28 |     9 |     0.21 | —                                                                    | Dependency resolution, Conflict detection  |
| 🟥   | `builder-analysis` |         3 |     627 |      27 |     5 |     0.14 | —                                                                    | Bundle size estimate, Dependency graph     |
| 🟥   | `builder-export`   |         3 |     491 |      20 |     5 |     0.23 | —                                                                    | Code generation, Config JSON export        |
| 🟥   | `builder-preview`  |         7 |     905 |      30 |     7 |     0.22 | —                                                                    | Sandbox iframe, Sample documents           |
| 🟦   | `builder-ui`       |         6 |   1,302 |      32 |    10 |     0.15 | logic-dense; needs file-by-file review (see docs/audit/per-package/) | Feature picker, Search, Share state in URL |

## Packages not yet placed in a category

| Tier | Package      | src files | src LOC | tests | test:src | flags |
| ---- | ------------ | --------: | ------: | ----: | -------: | ----- |
| 🟥   | `select-all` |         3 |      54 |     5 |     2.13 | —     |

## Logic-dense packages flagged for human review (🟦)

These pass `srcLoc ≥ 1000` and `testCases ≥ 10` but have `test:src < 0.3`.
Density rule v1 mis-tagged them as 🟥 thin; the actual implementation is
usually substantive. See per-package audits in `docs/audit/per-package/`.

| Package              | src LOC | tests | test:src | per-package audit                                                          |
| -------------------- | ------: | ----: | -------: | -------------------------------------------------------------------------- |
| `media-embed`        |   2,731 |    27 |     0.23 | _not yet reviewed_                                                         |
| `image`              |   2,727 |    29 |     0.22 | _not yet reviewed_                                                         |
| `table`              |   2,503 |    22 |     0.27 | [`docs/audit/per-package/table.md`](../../docs/audit/per-package/table.md) |
| `collaboration-core` |   2,421 |    24 |     0.29 | _not yet reviewed_                                                         |
| `code-block`         |   1,872 |    14 |     0.13 | _not yet reviewed_                                                         |
| `builder-ui`         |   1,302 |    10 |     0.15 | _not yet reviewed_                                                         |
| `list`               |   1,146 |    10 |     0.17 | _not yet reviewed_                                                         |
| `admonition`         |   1,033 |    12 |     0.24 | _not yet reviewed_                                                         |
| `list-properties`    |   1,009 |    12 |     0.21 | _not yet reviewed_                                                         |

## Top "skeleton-only" candidates

Packages tier-🟥 by intra-repo density rules, sorted by test count then LOC.

| Package                   | src LOC | tests | test:src | flags |
| ------------------------- | ------: | ----: | -------: | ----- |
| `json-data`               |      92 |     2 |     0.54 | —     |
| `real-time-collaboration` |     537 |     2 |      0.5 | —     |
| `static-renderer`         |      46 |     3 |     0.85 | —     |
| `html-comment`            |     176 |     3 |     0.52 | —     |
| `show-blocks`             |     264 |     3 |     0.36 | —     |
| `react`                   |     315 |     3 |      0.8 | —     |
| `vue`                     |     738 |     3 |      0.3 | —     |
| `general-html-support`    |     198 |     4 |     0.38 | —     |
| `import-word`             |     256 |     4 |     0.51 | —     |
| `export-pdf`              |     273 |     4 |      0.4 | —     |
| `special-characters`      |     410 |     4 |     0.24 | —     |
| `bookmark`                |     415 |     4 |      0.2 | —     |
| `accessibility`           |     422 |     4 |     0.17 | —     |
| `drag-handle`             |     563 |     4 |      0.2 | —     |
| `asset-manager`           |     787 |     4 |     0.13 | —     |
| `comments`                |   1,129 |     4 |     0.16 | —     |
| `select-all`              |      54 |     5 |     2.13 | —     |
| `horizontal-line`         |     203 |     5 |     0.59 | —     |
| `upload-adapter-base64`   |     212 |     5 |     0.52 | —     |
| `page-break`              |     291 |     5 |     0.36 | —     |
| `image-caption`           |     338 |     5 |     0.43 | —     |
| `headless-editor`         |     421 |     5 |     0.29 | —     |
| `diagnostics`             |     451 |     5 |     0.27 | —     |
| `html-embed`              |     472 |     5 |     0.21 | —     |
| `builder-export`          |     491 |     5 |     0.23 | —     |

## Packages with `NotYetImplementedError` or `Not implemented` throws

| Package  | NotYetImpl sites | "Not implemented" throws |
| -------- | ---------------: | -----------------------: |
| `engine` |                3 |                        0 |
