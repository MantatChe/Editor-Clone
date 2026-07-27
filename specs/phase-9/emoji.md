# P9-S05 — Emoji

**Status:** implemented

**Architecture:** Ch. 5.2 (UI), Ch. 4 (commands)

## Behavior

Typing `:` followed by an optional query (e.g. `:grin`) opens a searchable emoji balloon near the caret. Arrow keys move the selection; Enter inserts the highlighted emoji and removes the typed `:query`. A toolbar button opens the same picker in a dialog.

Data comes from `@emoji-mart/data` (native set). Search matches emoji id, display name, and keywords.

## Configuration

- `emoji.enabled` — master toggle
- `emoji.colonTrigger` — enable/disable `:` balloon (default on)

## Out of scope

- Skin tone picker UI
- Recent/frequent emoji tracking

## References (Class A only)

- Architecture Ch. 4, Ch. 5.2
