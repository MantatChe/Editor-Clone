<!-- SPDX-License-Identifier: MIT -->

# Phase 19 / Slice 02 — Code Block Metadata

## Scope

P19-S02 adds non-code metadata affordances to the existing `codeBlock` model:

- optional title/caption metadata, serialized as `data-code-title` on `<pre>`;
- optional line-number rendering, serialized as `data-code-line-numbers="true"` on `<pre>`;
- an editing-only copy-code button.

The feature is intentionally layered on top of the P19-S01 code block shape:
data remains semantic `<pre><code class="language-*">…</code></pre>`, while
editing affordances are rendered as overlays outside the editable code text.

## Model and data

- Model element: `codeBlock`.
- Existing attribute: `language`.
- New attributes:
  - `codeTitle` — normalized string title/caption.
  - `codeLineNumbers` — boolean line-number flag.
- Upcast:
  - reads `data-code-title` from `<pre>`;
  - reads truthy `data-code-line-numbers` from `<pre>`;
  - reads code text from the nested `<code>` when present, so metadata never
    becomes model text.
- Downcast:
  - emits `data-code-title` only when a non-empty title exists;
  - emits `data-code-line-numbers="true"` only when line numbers are enabled;
  - never emits editing overlay nodes into data output.

## Editing behavior

- The editing `<pre>` keeps only code text as editable text content.
- Title, line numbers, and copy button render in a `contenteditable="false"`
  overlay positioned outside the editable root.
- The overlay is non-serializing and is rebuilt after model/view changes,
  selection changes, resize, and scroll.
- Line numbers are visual/assistive metadata and are `aria-hidden`.
- The copy button is focusable and copies only code text by default.
- `codeBlock.metadata.copy.includeTitle: true` prepends the normalized title to
  copy output when a title exists.

## Commands and UI

- `codeBlockMetadata` updates the current code block:
  - `{ title: string | null }` sets or clears `codeTitle`;
  - `{ lineNumbers: boolean | null }` sets or clears `codeLineNumbers`.
- `codeBlockLineNumbers` is a toolbar toggle component backed by
  `codeBlockMetadata`.

## Acceptance coverage

- Unit coverage:
  - schema allows metadata attributes;
  - data round-trips title and line-number flags;
  - model text remains code-only;
  - metadata command sets and clears attributes;
  - copy formatting is code-only by default and includes title only when
    configured.
- Browser coverage:
  - rendered editing view exposes title, line numbers, and copy button without
    changing `pre.textContent`;
  - copy button writes code-only text;
  - command-driven metadata updates serialize and clear correctly.
