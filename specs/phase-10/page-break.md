# P10-S04 — Page Breaks

**Status:** implemented

**Architecture:** Ch. 5.3 (block widgets)

## Behavior

Insertable block widget (`pageBreak`) representing a manual page break. In the editing view it renders as a dashed line with a "Page break" label. Serializes as `<div class="page-break">`.

## Commands

- `pageBreak` — inserts a page break at the current block boundary.

## Out of scope

- Visual pagination overlay (P10-S05).
- Print CSS `@page` rules.

## References (Class A only)

- Architecture Ch. 5.3
