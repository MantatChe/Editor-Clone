<!-- SPDX-License-Identifier: MIT -->

# I-013 · `HEADLESS_EDITOR_DEFAULT_PLUGINS` is anemic vs `CLASSIC_EDITOR_PLUGINS`

|               |                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (DX paper cut for non-classic editor consumers)                                                                        |
| Status        | open                                                                                                                             |
| Discovered by | `docs/audit/per-package/editor-types.md`                                                                                         |
| Affects       | `@editor-clone/headless-editor`, downstream framework adapters (`@editor-clone/react`, `@editor-clone/vue`), `@editor-clone/static-renderer` |
| Linked spec   | _none yet_                                                                                                                       |

## Observation

`packages/classic-editor/src/plugins.ts` exports `CLASSIC_EDITOR_PLUGINS` — a list of **55 plugin constructors** covering Paragraph, Headings, Lists, Tables, Images, Links, basic styles, font, color, typing, undo, clipboard, hard-break, gap-cursor, placeholder, trailing-node, block-selection, drag-handle, details, admonition, invisible-characters, block-toolbar, contextual-toolbar, command-palette, floating-toolbar, math, diagram, rich-embed-card, etc.

`packages/headless-editor/src/headlesseditor.ts` exports `HEADLESS_EDITOR_DEFAULT_PLUGINS` — a list of **11 plugin constructors**:

- `ParagraphEditing`
- `BoldEditing` / `ItalicEditing` / `UnderlineEditing` / `StrikethroughEditing` / `SubscriptEditing` / `SuperscriptEditing` / `CodeEditing`
- `UndoEditing`
- `Typing`
- `Enter`

A user who wants a programmatically-driven full-featured editor (think: collaborative document API server, server-side document transformation pipeline, custom UI built on the React/Vue adapters) gets a bare-bones editor that doesn't even know about headings, lists, tables, images, or links by default. To get parity they have to manually import 30+ `*Editing` classes from across the repo:

```ts
import { HeadingEditing } from '@editor-clone/heading';
import { ListEditing } from '@editor-clone/list';
import { ListPropertiesEditing } from '@editor-clone/list-properties';
import { TableEditing } from '@editor-clone/table';
import { ImageEditing } from '@editor-clone/image';
import { ImageStyleEditing } from '@editor-clone/image-style';
import { ImageResizeEditing } from '@editor-clone/image-resize';
import { ImageCaptionEditing } from '@editor-clone/image-caption';
import { LinkEditing } from '@editor-clone/link';
// ... and so on for ~30 more imports
```

There's no parallel to `CLASSIC_EDITOR_PLUGINS` for the editing-only suffix. Static-renderer (`@editor-clone/static-renderer/staticrenderer.ts`) inherits this thinness — `renderHtml(html)` with default plugins won't preserve headings, lists, tables, etc. round-trip.

## Why it matters

- **Static rendering**: the most common use case for `static-renderer` is "preview this user-generated content server-side". Without lists / tables / images in the default plugin set, the rendered output silently strips structure. The user wonders why their bulleted list became three paragraphs.
- **Framework adapters**: React and Vue users who reach for `HeadlessEditor` because they want their own toolbar UI face the same paper cut. The "headless" promise is "I bring my own UI" — not "I bring my own list of every feature I want".
- **Discoverability tax**: a developer reading `HEADLESS_EDITOR_DEFAULT_PLUGINS` and seeing 11 entries reasonably assumes "this is the foundation, additional features are opt-in". They don't realize headings aren't opt-in unless they explicitly include `HeadingEditing`. Users will ship apps where heading round-trip silently fails.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Export a `HEADLESS_EDITOR_FULL_PLUGINS`** list mirroring `CLASSIC_EDITOR_PLUGINS` but using `*Editing` classes instead of `*` (so no UI toolbar dependencies). For every feature in `CLASSIC_EDITOR_PLUGINS`, find its editing-only counterpart and include it.
2. **Keep `HEADLESS_EDITOR_DEFAULT_PLUGINS` as the current 11**, but rename to `HEADLESS_EDITOR_MINIMAL_PLUGINS` for clarity. Add a doc comment: "Use `HEADLESS_EDITOR_FULL_PLUGINS` for parity with `ClassicEditor`'s default feature set."
3. **Audit which feature packages don't have an editing-only suffix**. Some (e.g. `command-palette`, `floating-toolbar`) are UI-only and shouldn't appear in headless. Document the exclusion list explicitly.
4. **Static-renderer's `renderHtml`**: default to `HEADLESS_EDITOR_FULL_PLUGINS` so server-rendering does the right thing out of the box.
5. **Test**: a round-trip test using all of `HEADLESS_EDITOR_FULL_PLUGINS` that asserts headings / lists / tables / images survive HTML → headless → HTML.

## Out of scope

- Re-architecting how feature packages split into UI / Editing classes — that's a separate refactor.
- A "let me opt out of these plugins" API for `ClassicEditor` — see I-014.
- Whether `Math`, `Diagram`, `RichEmbedCard` should be in any "default" list. These are heavier features with external dependencies; reasonable to require opt-in.

## Promotion path

Pure DX improvement. Most natural home: `specs/phase-<N>/headless-editor-default-feature-set.md`. Should land before any framework adapter (`@editor-clone/react`, `@editor-clone/vue`) starts onboarding users.
