<!-- SPDX-License-Identifier: MIT -->

# I-049 · `gap-cursor` depends on private view/renderer APIs and DOM hit-testing

|               |                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------ |
| Severity      | 🟧 medium (engine refactor risk; selection-critical path)                                        |
| Status        | open                                                                                             |
| Discovered by | `docs/audit/per-package/ergonomics.md`                                                           |
| Affects       | `@editor-clone/gap-cursor` (same pattern in `@editor-clone/drag-handle`, `@editor-clone/block-selection`) |
| Linked spec   | _none yet_                                                                                       |

## Observation

`packages/gap-cursor/src/gapcursorediting.ts` (577 LOC in the editing plugin alone) reaches into underscore-prefixed view internals:

| API                                       | Usage                                              |
| ----------------------------------------- | -------------------------------------------------- |
| `viewDocument._getRenderer()`             | DOM root + domConverter access                     |
| `viewElement._domElement`                 | Pointer hit-testing on block objects               |
| `viewDocument._setUserInitiatedSelection` | Suppress native selection echo                     |
| `viewDocument._setRendererOutput`         | Temporarily disable renderer output during gap set |

Pointer handlers iterate every root-level block object on each `mousedown`, calling `getBoundingClientRect()` with a 16px tolerance (`POINTER_HIT_TOLERANCE_PX`).

9 unit tests cover keyboard navigation and gap insertion, but do not stress scroll-container offsets, zero-layout DOM rects, or renderer API absence.

## Why it matters

Gap-cursor correctness is selection-critical: if `_setUserInitiatedSelection` or `_domElement` access breaks on an engine upgrade, the caret silently jumps out of gaps into adjacent text — a high-visibility UX failure with no typed public API contract.

The same private bridges appear in `drag-handle` and `block-selection`, forming a cross-package cluster (see also I-020 for `code-block` private renderer access).

## Audit-side suggestions

1. Promote a public `EditingView.getDomRoot()` / `Mapper.toDomElement()` (or documented stable accessor) on the engine.
2. Add headless-safe fallbacks when renderer/DOM is unavailable (already partial — gap-cursor returns null, but tests don't cover it).
3. Table-drive pointer hit-tests: zero-size rects, scrolled containers, nested editable hosts.

## Out of scope

- Rewriting gap-cursor to avoid DOM entirely — some geometry is unavoidable for pointer picking.
- Touch-specific gap-cursor gestures (separate from drag-handle touch gap I-051).

## Promotion path

Engine API stabilization slice, then gap-cursor test hardening in the same PR or immediately after.
