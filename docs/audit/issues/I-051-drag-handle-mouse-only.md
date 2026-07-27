<!-- SPDX-License-Identifier: MIT -->

# I-051 · `drag-handle` is mouse-only — no PointerEvent / touch reorder path

|               |                                        |
| ------------- | -------------------------------------- |
| Severity      | 🟧 medium (mobile/a11y gap)            |
| Status        | open                                   |
| Discovered by | `docs/audit/per-package/ergonomics.md` |
| Affects       | `@editor-clone/drag-handle`               |
| Linked spec   | _none yet_                             |

## Observation

`DragHandleEditing` wires `mousedown`, `mousemove`, `mouseup` on the view document and `window` (capture phase). There are **no** `pointerdown` / `touchstart` handlers and no HTML5 `dataTransfer` DnD pipeline.

Drag threshold: `DEFAULT_DRAG_START_THRESHOLD_PX` via `Math.hypot` on mouse coordinates.

4 unit tests cover handle attribute stamping and command-backed selection integration. **None simulate crossing the drag threshold or drop-index calculation.**

Reorder executes only within the same editor instance via `MOVE_SELECTED_BLOCKS_TO_COMMAND` — no cross-editor drop surface (acceptable), but also no touch device support.

## Why it matters

Mobile and tablet editors cannot reorder blocks via the handle affordance. Pointer events would unify mouse/touch/pen with one code path and improve a11y for switch devices.

## Audit-side suggestions

1. Migrate to `pointerdown` / `pointermove` / `pointerup` with `setPointerCapture`.
2. Add tests that fire synthetic pointer events crossing the drag threshold and assert drop index + model move.
3. Consider larger touch hit targets via config (`gutterPx` / `verticalTolerancePx` already exist).

## Out of scope

- Cross-editor drag-and-drop (security-sensitive; would need explicit sanitization spec).
- Keyboard-only block reorder (already in `block-selection` via Ctrl+Alt+Shift+arrows).

## Promotion path

Mobile ergonomics slice alongside I-009 (mobile observers wiring) if touch editing becomes a P24 priority.
