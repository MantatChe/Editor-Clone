<!-- SPDX-License-Identifier: MIT -->

# I-035 · `@editor-clone/media-embed-resize` + `@editor-clone/image-resize`: width/style math duplicated (~95 LOC)

|               |                                                            |
| ------------- | ---------------------------------------------------------- |
| Severity      | 🟧 medium (maintenance drift risk, not a user-visible bug) |
| Status        | open                                                       |
| Discovered by | `docs/audit/per-package/media.md`                          |
| Affects       | `@editor-clone/media-embed-resize`, `@editor-clone/image-resize` |
| Linked spec   | _none yet_                                                 |

## Observation

`packages/media-embed-resize/src/mediaembedresizestyle.ts` and `packages/image-resize/src/imageresizestyle.ts` contain **parallel implementations** of:

- `parseStyle` / `mergeStyle` (CSS declaration parsing)
- `normalizeMediaEmbedWidth` / `normalizeImageWidth` (identical `WIDTH_VALUE_RE`)
- `parseWidthPx`
- `formatWidthFromPixels`
- `nudgeWidth`

The editing plugins (`mediaembedresizeediting.ts`, `imageresizeediting.ts`) follow the same lifecycle: pointer drag on corner handles → preview width → command commit → Shift+Arrow nudge → Escape revert.

Only the model element names and view wrapper traversal differ.

## Why it matters

Bugfixes to width clamping, percent rounding, or style parsing must land twice. The two files already share identical regex and arithmetic — any future change to min-width behavior or `%` precision will likely diverge silently because there are separate test files with overlapping but not identical cases.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Extract `@editor-clone/widget-resize` or add to `@editor-clone/utils`:** `parseStyle`, `mergeStyle`, `normalizeWidth(value)`, `formatWidthFromPixels`, `nudgeWidth` with generic naming.
2. **Keep thin wrappers** in each package for element-specific upcast/downcast and view targeting.
3. **Single table-driven test file** for shared width math imported by both packages’ test suites.
4. Optional: generic `ResizeHandleEditing` base class parameterized by model predicate + wrapper finder — larger refactor, lower priority than utils extraction.

## Out of scope

- Unifying pointer-handle DOM creation (still divergent inline styles).
- Table/image caption resize — separate features.

## Promotion path

Low-risk refactor slice: extract utils + re-export from both packages; run both test suites unchanged. No behavior change expected if done mechanically.
