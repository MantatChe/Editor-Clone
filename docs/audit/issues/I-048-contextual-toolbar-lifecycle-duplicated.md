<!-- SPDX-License-Identifier: MIT -->

# I-048 · Contextual toolbar trio duplicates mount/sync/lifecycle (~350+ LOC)

|               |                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------ |
| Severity      | 🟧 medium (maintainability; a11y behavior drifts per package)                              |
| Status        | open                                                                                       |
| Discovered by | `docs/audit/per-package/contextual-ui.md`                                                  |
| Affects       | `@editor-clone/floating-toolbar`, `@editor-clone/contextual-toolbar`, `@editor-clone/block-toolbar` |
| Linked spec   | _none yet_                                                                                 |

## Observation

The three P22 toolbar packages each ship a near-identical `*ToolbarUI` plugin skeleton:

- `config.define` + focus keystroke + Escape-to-close
- `_mount` → `ensurePositionedContainer` → append view to container
- `_scheduleSync` / `queueMicrotask` / `_syncNow` open-close loop
- Listeners on `selection change:range`, `change:data`, `change:isComposing`, `resize`, capture-phase `scroll`
- Duplicated helpers: `resolveEditableElement`, `resolveEditorUIElement`, `read*Config`, `normalizeOffset`, `nonZeroRect`, `isZeroLayoutRect`

Only `@editor-clone/floating-toolbar` factors collision-aware positioning into `positioning.ts` (tested). `@editor-clone/contextual-toolbar` and `@editor-clone/block-toolbar` inline simpler top/bottom flip math in their View classes without viewport margin clamping.

Estimated duplicated boilerplate: **350–450 LOC** across 4,678 total LOC in the category.

## Why it matters

Each copy can drift independently on:

- IME composition handling (when to close)
- Focus return after Escape / execute
- Scroll/resize refresh timing
- Container `position: relative` injection side effects

Fixing an a11y bug in one toolbar currently requires auditing two others manually. This is the same class of problem as I-002 (missing shared UI primitives), but scoped to code that already exists.

## Audit-side suggestions

1. Extract a `@editor-clone/ui` `ToolbarHostMixin` or small `@editor-clone/toolbar-host` internal package: mount, sync scheduling, container resolution, global listener attach/detach.
2. Unify positioning behind one module — promote `floating-toolbar/positioning.ts` or generalize it for widget-rect anchors (contextual + block toolbars).
3. Add cross-package integration tests that assert identical Escape/focus-return behavior.

## Out of scope

- Building full `BalloonPanelView` (tracked separately as I-002).
- Merging the three toolbars into one plugin — they serve different triggers (text selection vs widget vs block rail).

## Promotion path

Refactor-only slice after I-002 lands dropdown/dialog primitives, or as a standalone P24 hygiene PR touching only the three packages.
