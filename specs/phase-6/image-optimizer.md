# P6-S09 — Image Optimizer Hooks

**Status:** implemented

## Behavior

Defines an **`ImageOptimizer`** interface (crop, rotate, flip, mirror) invoked from a balloon button. Hook-only slice; concrete UIs ship in Phase 15.

## Schema additions

- None required in model beyond optional transient editing markers — **TBD**.

## Out of scope

- CKBox/Uploadcare-like implementations (Phase 15).

## References (Class A only)

- Architecture: Ch. 4.1 (plugin lifecycle), Phase 15 file management
