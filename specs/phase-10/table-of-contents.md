# P10-S02 — Table of Contents

**Status:** implemented

**Architecture:** Ch. 5.3 (in-content widgets)

## Behavior

Insertable block widget (`tableOfContents`) that renders a hierarchical list of document headings. The list updates when headings are added, removed, or renamed. Clicking an entry in the editing view scrolls to that heading and places the caret at its start.

## Configuration

- Model attribute `maxHeadingLevel` (1–6, default `6`) — only headings at or below this level appear in the list.

## Commands

- `insertTableOfContents` — inserts a TOC widget at the current block boundary.

## Data pipeline

Serializes as `<nav class="table-of-contents">` with a nested `<ol>` of heading labels. Editing-only interactivity; exported HTML is a static snapshot of heading text at save time.

## Out of scope

- Anchor links with generated heading IDs in exported HTML.
- Multiple TOC instances with different scopes (each lists all document headings).
- Drag-and-drop reordering.

## References (Class A only)

- Architecture Ch. 5.3
