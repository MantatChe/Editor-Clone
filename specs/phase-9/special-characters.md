# P9-S04 — Special Characters

**Status:** implemented

**Architecture:** Ch. 5.2 (UI), Ch. 4 (commands)

## Behavior

Toolbar dialog exposes categorized character grids. Default sets: currency, math, arrows, latin, mathematical, text. Clicking a tile inserts the character at the caret via `specialCharacters` command.

## Configuration

- `specialCharacters.enabled` — master toggle
- `specialCharacters.sets` — override predefined categories

## Out of scope

- Emoji picker (P9-S05).
- Search/filter within the grid.

## References (Class A only)

- Architecture Ch. 4, Ch. 5.2
