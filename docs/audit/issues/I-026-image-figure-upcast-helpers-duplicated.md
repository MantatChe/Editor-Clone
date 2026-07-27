<!-- SPDX-License-Identifier: MIT -->

# I-026 · Image packages: `figure` upcast helpers duplicated across 5 conversion modules

|               |                                                                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (consumable coordination fragility; ~200 LOC duplicated view-tree logic)                                                       |
| Status        | open                                                                                                                                     |
| Discovered by | `docs/audit/per-package/images.md`                                                                                                       |
| Affects       | `@editor-clone/image`, `@editor-clone/image-caption`, `@editor-clone/image-resize`, `@editor-clone/image-style`, `@editor-clone/image` (link submodule) |
| Linked spec   | _none yet_                                                                                                                               |

## Observation

Multiple packages register competing `figure` upcast handlers at `priorities.highest` (or high), each reimplementing the same view-tree utilities:

| Helper                                     | Copies                                                                                                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hasFigcaption(element)`                   | `imagelinkconversion.ts:23-27`, `imageresizeupcast.ts:11-15`, `imagestyleconversion.ts:42-46`, `imagecaptionconversion.ts:30-34`                         |
| `findImgViewElement` / `findBlockImageImg` | `imageconversion.ts:216-224`, `imageresizeutils.ts:40-49`, `imagestyleconversion.ts:17-26`, `imagecaptionconversion.ts:18-27`, `imagelinkutils.ts:37-46` |
| Width sniff from `style`/`width` attr      | `imagelinkconversion.ts:39-49`, `imageresizeupcast.ts` + `imageresizestyle.ts`, `imagestyleconversion.ts:29-39`                                          |
| Style class → model attr                   | `imagelinkconversion.ts:52-74` (hardcoded map), `imagestyleconversion.ts:58-59` (config-driven)                                                          |

Priority stack when all plugins loaded:

1. Caption (`priorities.highest`) — captures figures **with** figcaption.
2. Link / resize / style (`priorities.highest`) — each skips figures **without** figcaption via `hasFigcaption` guard.
3. Base image (`priorities.high`) — fallback for plain figures.

This works today because guards are consistent, but **`hasFigcaption` and img-finder logic must stay identical** across five files or consumable consumption order breaks (double-upcast or dropped attributes). `imagelinkconversion.ts` additionally duplicates `normalizeImageWidth` and a static style class map instead of delegating to loaded plugins.

## Why it matters

- **Fragile coordination:** adding a new figure attribute (e.g., picture `sources`) requires editing every highest-priority handler or risking partial attribute loss.
- **Duplicate maintenance:** width regex and class sniffing already drift — link uses hardcoded `DEFAULT_STYLE_CLASS_TO_NAME` (`imagelinkconversion.ts:15-21`) while style uses config definitions.
- **Testing gap:** no single test matrix for "all satellites loaded" × figure variants (linked, styled, sized, captioned, combinations).

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Extract shared view helpers** to `@editor-clone/image` (e.g., `figureupcasthelpers.ts`): `hasFigcaption`, `findImgInFigure`, `readFigureImageAttributes(editor, figure)` that schema-guards optional attrs (width, style, linkHref) — modeled on `imagelinkconversion.ts:86-106`.
2. **Single highest-priority figure upcast** in `@editor-clone/image` that merges optional attributes when schema allows, instead of four competing handlers.
3. **Consumable tests:** paste fixtures for captioned+linked+styled+sized figures; assert one model element with all attributes.
4. **Pairs with I-024:** width/style reads should not require hard package deps — schema-guarded reads only.

## Out of scope

- Rewriting the entire conversion registration API (engine-level `upcastForAllBlocks` from I-019 is a different shape).
- Inline image figure handling (inline uses bare `<img>` upcast).

## Promotion path

Medium refactor — likely a spec slice before adding PictureEditing or further image satellites. Cluster with I-023 (selection DRY) and I-024 (style/resize decoupling) under a "P6 image composition hardening" milestone.
