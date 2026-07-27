# P12-S02 — Word and Character Count

Status: implemented in this branch.

## Clean-room scope

This slice implements a self-contained word/character count plugin without consulting Reference Editor source or documentation.

## Acceptance criteria

- The `WordCount` plugin exposes observable `words` and `characters` properties.
- The `wordCount` component renders an accessible live status view that can be placed in the playground toolbar.
- `wordCount.container` mounts the same status semantics into a caller-provided DOM container.
- The model text collector counts only user-authored text nodes for `characters`; structural separators used to protect word boundaries between blocks are not counted as characters.
- Unicode segmentation uses `Intl.Segmenter` when available, with a deterministic Unicode fallback.

## Verification

- Package unit coverage: `pnpm --filter @editor-clone/word-count test`.
- Browser coverage: P12 feature probes verify observable stats, toolbar rendering, and live updates.
