# D-001 — Image feature package layout

**Status:** Accepted  
**Date:** 2026-06-11  
**Slices affected:** P6-S01 … P6-S09, future P11 media-embed-resize pattern

## Context

The phase skeleton (`docs/prompts/phase-1-through-17-skeleton.md`) planned separate packages for several image sub-features (e.g. `packages/image-upload/**`, `packages/image-resize/**`). Implementation diverged:

| Slice                      | Skeleton path                | Actual path                         |
| -------------------------- | ---------------------------- | ----------------------------------- |
| P6-S01 block/inline images | `packages/image/src/core/**` | `packages/image/src/\*\*            |
| P6-S02 upload adapter      | `packages/image-upload/**`   | `packages/image/src/imageupload.ts` |
| P6-S03 resize (planned)    | `packages/image-resize/**`   | — (this decision)                   |

P6-S01/S02 shipping inside `@editor-clone/image` is a **historical embedding** — acceptable sunk cost; **do not refactor** upload out of the image package.

## Decision

1. **P6-S01 / P6-S02 remain embedded** in `@editor-clone/image`. No retroactive split.
2. **P6-S03 onward**, each optional image sub-feature ships as its **own package**:
   - P6-S03 → `@editor-clone/image-resize` (`packages/image-resize/`)
   - P6-S04 → `@editor-clone/image-caption` (planned)
   - P6-S05 alt UI → extend `@editor-clone/image` or `@editor-clone/image-alt` (TBD at slice prompt)
   - P6-S07 → `@editor-clone/image-style` (planned)
   - P6-S09 optimizer hooks → `@editor-clone/image-optimizer` or `packages/image/src/optimizer/` only if hook surface is tiny (decide per slice)
3. **Integrators** add `@editor-clone/image` for core widgets; add `@editor-clone/image-resize` (etc.) only when resize is wanted.
4. **P11 media-embed-resize** follows the same pattern: separate optional package, not embedded in media-embed core.

## Rationale

- Optional features stay opt-in (comment/read-only embeds skip resize bundle).
- Signals **core vs feature plugin** alignment with project doctrine (Architecture Ch. 1.4).
- One-time awkwardness (S01/S02 embedded, S03+ split) beats re-debating layout on every slice.
- Independent package cost (~package.json + tsup + changeset) is smaller than repeated path ambiguity for agents and humans.

## Consequences

- Classic editor / demo bundles must explicitly `requires` / import `@editor-clone/image-resize` when resize is desired.
- Slice prompts for P6-S04+ must cite this ADR for package path, not infer from P6-S02 layout.
- Skeleton file paths for P6-S02 remain stale relative to code; treat **this ADR + per-slice spec** as authoritative over skeleton placeholders.

## Related specs

- `specs/phase-6/image-resize.md` — drag/view-vs-model and corner-only handles
- `specs/phase-6/images.md` — phase index

## Follow-up (engine API debt)

- **`getDomConverter()` public surface:** `@editor-clone/image-resize` reads the editing DOM via `view._getRenderer()?.domConverter` (private). Expose a supported getter on `EditingController` or the view module so resize (and future widget features) do not depend on underscore-prefixed internals. Track as engine-api-debt; happy-dom unit tests may not catch regressions if renderer wiring changes.
