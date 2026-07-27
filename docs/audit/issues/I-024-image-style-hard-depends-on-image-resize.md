<!-- SPDX-License-Identifier: MIT -->

# I-024 · `@editor-clone/image-style`: hard package dependency on `@editor-clone/image-resize`

|               |                                                                            |
| ------------- | -------------------------------------------------------------------------- |
| Severity      | 🏗️ architecture (D-001 opt-in split violated; unnecessary bundle coupling) |
| Status        | open                                                                       |
| Discovered by | `docs/audit/per-package/images.md`                                         |
| Affects       | `@editor-clone/image-style`, `@editor-clone/image-resize`                        |
| Linked spec   | _none yet_                                                                 |

## Observation

`docs/decisions/D-001-image-package-layout.md` §Decision point 3 states integrators add `@editor-clone/image-resize` **only when resize is wanted**. Yet `@editor-clone/image-style` declares a workspace dependency on `@editor-clone/image-resize` in `package.json:40` and imports width normalization at conversion time:

```ts
import { IMAGE_WIDTH, normalizeImageWidth } from '@editor-clone/image-resize';
```

(`packages/image-style/src/imagestyleconversion.ts:7`, used in `readImageWidthFromViewElement` at lines 29-39)

Style-only bundles therefore pull the entire resize package even when the host disables resize handles. By contrast, `@editor-clone/image`'s link upcast (`imagelinkconversion.ts:86-106`) reads optional `width` **only when** `schema.checkAttribute(IMAGE_BLOCK, IMAGE_WIDTH)` — no hard dependency on the resize package; it inlines a minimal normalizer locally.

## Why it matters

- **Layering violation:** optional satellite features should compose via schema + conversion priority, not npm dependency edges.
- **Bundle size:** style presets (CSS class names on `<figure>`) do not inherently require resize logic; bundlers cannot tree-shake the dependency while the import remains.
- **Integrator confusion:** README/D-001 say resize is opt-in, but style is not opt-in without resize.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Remove `@editor-clone/image-resize` from `image-style` dependencies.**
2. **Mirror the link upcast pattern:** in style's figure handler, call `schema.checkAttribute(IMAGE_BLOCK, IMAGE_WIDTH)` before reading width; use a tiny local `normalizeImageWidth` (px/%) or import a shared normalizer from `@editor-clone/image` if extracted.
3. **Integration test:** load `ImageStyle` without `ImageResize` — paste `<figure class="image-style-side"><img style="width:120px" src="…">` should retain style even when width is dropped (current core behavior without resize loaded).
4. **Document** in `image-style` README that width round-trip requires `@editor-clone/image-resize`, while alignment presets do not.

## Out of scope

- Merging style and resize into one package (opposite of D-001).
- Inline image styles (separate feature).

## Promotion path

Small refactor — likely one PR touching `imagestyleconversion.ts`, `package.json`, and a test. Pairs with I-026 (figure upcast dedup) but can land independently.
