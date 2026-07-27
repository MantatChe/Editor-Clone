# P10-S01 — Document Outline

**Status:** implemented

**Architecture:** Ch. 5.3 (UI chrome — sidebar panels)

## Behavior

A sidebar panel listing all heading elements (`heading1`–`heading6`) in document order, hierarchically indented by heading level. Clicking an entry scrolls the editing view to that heading and places the caret at its start. The list updates reactively when headings are added, removed, or have their level changed.

## Commands

- `documentOutline` — boolean toggle for sidebar visibility

## Model

Reads heading model elements (`heading1` through `heading6`). Does not modify the model. The outline is a pure editing-view chrome layer.

## Out of scope

- Drag-and-drop reordering of headings.
- Table of contents in-content widget (P10-S02).
- Configurable depth filtering (all heading levels are always shown).

## References (Class A only)

- Architecture Ch. 5.3
