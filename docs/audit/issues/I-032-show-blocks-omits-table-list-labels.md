<!-- SPDX-License-Identifier: MIT -->

# I-032 · `@editor-clone/show-blocks`: CSS label rules omit tables, lists, and plugin blocks

|               |                                                           |
| ------------- | --------------------------------------------------------- |
| Severity      | 🟧 medium (feature incomplete vs. "block outline" intent) |
| Status        | open                                                      |
| Discovered by | `docs/audit/per-package/productivity.md`                  |
| Affects       | `@editor-clone/show-blocks`                                  |
| Linked spec   | _none yet_                                                |

## Observation

`installShowBlocksStyles` (`showblocksstyles.ts:5-15`) defines `BLOCK_LABEL_RULES` for exactly seven selector groups:

- `p` / `.editor-paragraph`
- `h1–h6` / `.editor-headingN`
- `blockquote` / `.editor-block-quote`
- `pre` / `.editor-code-block`

When show-blocks is toggled on, `::before` pseudo-labels render only for those elements inside `.show-blocks-root`.

**Not labeled:** `table`, `ul`/`ol`/`li`, `figure`, `hr`, admonition blocks, todo-list items, or any block registered by future plugins — even though the classic editor ships table and list plugins whose editing views use distinct class names.

Tests (`showblocks.test.ts`) assert CSS injection and root-class toggle but do not enumerate which block types receive labels.

## Why it matters

The README productivity row describes "Block outline overlay." Users enabling show-blocks in a document with tables and lists see labels on paragraphs and headings only — the overlay gives a false sense of completeness. Extending the rules requires editing a hardcoded array rather than deriving labels from schema block registrations.

## Audit-side suggestions

1. Extend `BLOCK_LABEL_RULES` with table (`table`, `.editor-table`), list (`ul`, `ol`, `.editor-list`), and horizontal rule selectors at minimum.
2. Longer term: generate rules from schema `$block` registrations + downcast view classes (same hardcoding smell as I-019 for upcasts).
3. Add test asserting injected CSS contains a table selector when table plugin is loaded.

## Out of scope

- Per-editor instance stylesheets (global `<style>` tag is acceptable for now).
- Multi-root show-blocks (single `main` root only).

## Promotion path

Incremental CSS rule additions + snapshot test. Can land without schema integration.
