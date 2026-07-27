# @editor-clone/image

## 0.1.0

### Minor Changes

- 802e312: Add image alt text editing (P6-S05): `imageAltText` command, toolbar dialog, optional `image.alt.warnOnMissing` marker on selected widgets. Wire into ClassicEditor default plugins.
- 136bbb7: Add ImageOptimizer hook interface, optimizeImage command, and toolbar balloon integration point for P6-S09.

### Patch Changes

- 95d7f1d: Add optional `@editor-clone/image-resize` (P6-S03 corner-handle resize). Move width upcast/schema to image-resize; `@editor-clone/image` exports `readImageSourceAttributes` only (pasted width requires image-resize). Wire into ClassicEditor default plugins.
- 4d2db86: Replace native prompt with validated URL dropdown for P6-S06 image insert via URL.
- 915d023: Add block image linkHref model attribute, conversion, linkImage command, and toolbar link balloon UI for P6-S08.
- Updated dependencies [c184831]
- Updated dependencies [8aff3da]
- Updated dependencies [bd1092a]
- Updated dependencies [9941917]
- Updated dependencies [fed1a3a]
- Updated dependencies [638c404]
- Updated dependencies [cc6cb42]
  - @editor-clone/engine@0.1.0
  - @editor-clone/ui@0.1.0
  - @editor-clone/core@0.0.1
  - @editor-clone/link@0.0.1
  - @editor-clone/paragraph@0.0.1
  - @editor-clone/widget@0.0.1
