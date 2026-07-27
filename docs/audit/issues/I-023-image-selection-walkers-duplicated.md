<!-- SPDX-License-Identifier: MIT -->

# I-023 · `@editor-clone/image` satellites: `findSelectedBlockImage` / `findSelectedImage` duplicated 4×

|               |                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (drift risk; pairs with I-018 selection-walker cluster)                                                                             |
| Status        | open                                                                                                                                          |
| Discovered by | `docs/audit/per-package/images.md`                                                                                                            |
| Affects       | `@editor-clone/image`, `@editor-clone/image-caption`, `@editor-clone/image-resize`, `@editor-clone/image-style`, `@editor-clone/image` (link/alt submodules) |
| Linked spec   | _none yet_                                                                                                                                    |

## Observation

Block-image and generic-image selection resolution is copy-pasted across satellite packages instead of exported once from `@editor-clone/image`:

**`findSelectedBlockImage` (caption-aware, ~30 LOC each):**

- `packages/image/src/link/imagelinkutils.ts:6-34`
- `packages/image-caption/src/imagecaptionutils.ts:14-39`
- `packages/image-style/src/imagestyleutils.ts:45-73`

**`findSelectedImage` (block + inline, ~20 LOC each):**

- `packages/image/src/alt/imagealtutils.ts:11-29`
- `packages/image-resize/src/imageresizeutils.ts:12-27`

Each copy walks: selected element → ancestor chain → `nodeBefore`/`nodeAfter` adjacency. Caption-aware variants additionally resolve `imageCaption` parent to owning `image`. Implementations are already diverging — `imagelinkutils.ts:11` uses string literal `'imageCaption'` while caption package uses `IMAGE_CAPTION` constant.

`@editor-clone/image-resize` re-exports its duplicate as public API (`imageresizeediting.ts:350`, `index.ts:16`) even though `@editor-clone/image` exports `findSelectedImage` from alt utils (`index.ts:51`).

## Why it matters

- **Drift risk:** a fix for selection-inside-caption or widget-adjacent caret (e.g., selecting caption text should target block image) must be applied in four places. I-018 documents the same pattern for block-formatting packages; image satellites repeat it.
- **Public API pollution:** resize exports a second `findSelectedImage` symbol, inviting importers to depend on the wrong copy.
- **Test duplication:** each satellite's command tests implicitly re-verify selection walking instead of one exhaustive `@editor-clone/image` unit suite.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Export canonical helpers from `@editor-clone/image`:** `findSelectedImage(document)` for block+inline; `findSelectedBlockImage(document)` with caption-aware resolution. Place in `imageutils.ts` or a dedicated `imageselection.ts`.
2. **Delete duplicates** in caption, style, resize, link utils; import from `@editor-clone/image`.
3. **Table-driven tests** for: widget selected; caret inside caption; caret before/after inline image; collapsed selection on `imageInline` parent text.
4. **Optional engine helper** (longer term, pairs with I-018): `Selection.findNearestObject(predicate)` to generalize the pattern.

## Out of scope

- Inline image style support (product feature).
- Widget-internal selection for non-image widgets.

## Promotion path

Low-risk refactor confined to image packages. Natural home: next P6 touch or a dedicated "image selection DRY" sub-slice. Should land before adding more image satellites (picture editing, crop) to avoid a fifth copy.
