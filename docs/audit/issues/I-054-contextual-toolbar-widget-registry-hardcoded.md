<!-- SPDX-License-Identifier: MIT -->

# I-054 · `contextual-toolbar` hardcodes widget model registry — no schema discovery

|               |                                                   |
| ------------- | ------------------------------------------------- |
| Severity      | 🟧 medium (maintenance gap when new widgets land) |
| Status        | open                                              |
| Discovered by | `docs/audit/per-package/contextual-ui.md`         |
| Affects       | `@editor-clone/contextual-toolbar`                   |
| Linked spec   | _none yet_                                        |

## Observation

`CONTEXTUAL_WIDGET_MODEL_NAMES` in `packages/contextual-toolbar/src/constants.ts` maps widget keys to model names:

- `image`, `table`, `mediaEmbed`, `math`, `details` (+ caption normalization logic in `normalizeCandidate`)

`widgetNameForModel` linear-scans this map. New block widgets (`diagram`, `admonition`, code blocks as widgets, etc.) **do not** get contextual toolbars until the constant is manually extended.

No plugin registration hook exists (contrast: `DragHandleEditing.rootBlockModelNames` scans schema definitions dynamically).

## Why it matters

Every new widget package requires a cross-package edit to `contextual-toolbar` constants + default item lists — easy to forget, causing "selected widget has no toolbar" bugs that look like feature absence.

## Audit-side suggestions

1. Allow widgets to register contextual toolbar item lists via `editor.config` merge or a `ContextualToolbarRegistry` on the editor.
2. Or derive candidates from schema `isObject` + `isBlock` with an opt-in attribute.
3. Add test asserting `diagram` / `admonition` widgets resolve when registered (once mechanism exists).

## Out of scope

- Defining default toolbar items for every widget — product decision per widget package.

## Promotion path

Architecture slice before P24 widget expansion; can land as config-only extension without breaking existing defaults.
