# P9-S03 — Autoformat

**Status:** implemented

**Architecture:** Ch. 4 (commands), post-typing `change:data` transforms

## Behavior

Markdown-like typing triggers run after text lands in the model (AutoLink-style `change:data` hook). Default formats:

- `**text**` → bold (strip markers)
- `*text*` → italic (strip markers)
- `# ` at block start → heading level from hash count (requires matching heading in config)
- ` ``` ` at block start → code block

Each format can be disabled via `autoformat.formats`.

## Out of scope

- Bulk Markdown paste/getData (P8-S04).
- Smart punctuation transforms (P9-S06).

## References (Class A only)

- Architecture Ch. 4
