# Phase 18 / S07 — Admonitions / Warning / Callout Blocks

## Scope

Implement semantic callout/admonition blocks without inspecting the reference editor vendor sources. The feature is model-owned rather than a style-only class so comments, track changes, collaboration operations, copy/paste, and Markdown I/O have stable anchors.

## Model

- `admonition` is a selectable block container.
- `admonitionTitle` is a required editable title child.
- `admonitionContent` is a required editable block-content child.
- `admonitionType` stores the semantic variant: `note`, `tip`, `warning`, `danger`, `info` by default, with config-defined extensions.
- `admonitionIcon` stores an explicit custom icon when supplied. Default icons come from configuration and are editing affordances unless data imports/commands provide an explicit icon.

## Data conversion

- Import accepts `aside`, `section`, or `div` elements with `data-admonition-type` and/or `admonition-*` classes.
- Export writes `<aside class="admonition admonition-warning" data-admonition-type="warning">...`.
- Titles round-trip through `.admonition-title`; body blocks remain direct semantic children in data.

## Markdown I/O

When Markdown I/O is enabled, fenced admonition syntax maps to the same HTML/model structure:

```md
:::warning Watch out
Body text.
:::
```

Export emits the same fenced syntax.

## Acceptance checks

- Unit tests cover schema, insert/type commands, config-defined titles/icons, HTML round-trip, and Markdown round-trip.
- Browser smoke covers command insertion and semantic variant updates without leaking editing-only markers into data.
