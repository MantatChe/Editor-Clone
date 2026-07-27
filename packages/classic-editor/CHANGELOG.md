# @editor-clone/classic-editor

## Unreleased

### Minor Changes

- Add an optional accessible menu bar and expose LTR/RTL block-direction actions
  under Format whenever the block-direction command is available.

## 0.1.0

### Minor Changes

- 136bbb7: Add ImageOptimizer hook interface, optimizeImage command, and toolbar balloon integration point for P6-S09.
- cc6cb42: Slim default ClassicEditor toolbar, fix multi-row layout, and size dialog toolbar icons consistently.

### Patch Changes

- 95d7f1d: Add optional `@editor-clone/image-resize` (P6-S03 corner-handle resize). Move width upcast/schema to image-resize; `@editor-clone/image` exports `readImageSourceAttributes` only (pasted width requires image-resize). Wire into ClassicEditor default plugins.
- 0a4b257: Add optional `@editor-clone/image-caption` (P6-S04): `toggleImageCaption`, semantic `<figure><img><figcaption>` data output, nested editable caption in the widget shell. Wire into ClassicEditor default plugins.
- 802e312: Add image alt text editing (P6-S05): `imageAltText` command, toolbar dialog, optional `image.alt.warnOnMissing` marker on selected widgets. Wire into ClassicEditor default plugins.
- 225f84e: Add configurable block image display presets with model `imageStyle` attribute for P6-S07.
- 8aff3da: Add Office HTML detection, MSO list reconstruction tracer, and clipboard prepareOfficeHtml hook for P7-S02.
- 939d8bf: Add drag-and-drop HTML import, internal text move, and image file delegation tracer for P7-S04.
- Updated dependencies [95d7f1d]
- Updated dependencies [0a4b257]
- Updated dependencies [802e312]
- Updated dependencies [4d2db86]
- Updated dependencies [225f84e]
- Updated dependencies [915d023]
- Updated dependencies [136bbb7]
- Updated dependencies [c184831]
- Updated dependencies [8aff3da]
- Updated dependencies [bd1092a]
- Updated dependencies [939d8bf]
- Updated dependencies [59f1876]
- Updated dependencies [9941917]
- Updated dependencies [fed1a3a]
- Updated dependencies [638c404]
- Updated dependencies [e43a15b]
- Updated dependencies [ca1ed51]
- Updated dependencies [08b416a]
- Updated dependencies [35dbbcf]
- Updated dependencies [cc6cb42]
- Updated dependencies [cc6cb42]
  - @editor-clone/image-resize@0.1.0
  - @editor-clone/image@0.1.0
  - @editor-clone/image-caption@0.1.0
  - @editor-clone/image-style@0.1.0
  - @editor-clone/engine@0.1.0
  - @editor-clone/clipboard@0.1.0
  - @editor-clone/paste-from-office@0.1.0
  - @editor-clone/find-and-replace@0.1.0
  - @editor-clone/show-blocks@0.1.0
  - @editor-clone/autoformat@0.1.0
  - @editor-clone/special-characters@0.1.0
  - @editor-clone/emoji@0.1.0
  - @editor-clone/ui@0.1.0
  - @editor-clone/alignment@0.0.1
  - @editor-clone/basic-styles@0.0.1
  - @editor-clone/block-quote@0.0.1
  - @editor-clone/bookmark@0.0.1
  - @editor-clone/code-block@0.0.1
  - @editor-clone/color@0.0.1
  - @editor-clone/core@0.0.1
  - @editor-clone/enter@0.0.1
  - @editor-clone/font@0.0.1
  - @editor-clone/heading@0.0.1
  - @editor-clone/highlight@0.0.1
  - @editor-clone/horizontal-line@0.0.1
  - @editor-clone/indent@0.0.1
  - @editor-clone/line-height@0.0.1
  - @editor-clone/link@0.0.1
  - @editor-clone/list@0.0.1
  - @editor-clone/list-properties@0.0.1
  - @editor-clone/multi-level-list@0.0.1
  - @editor-clone/paragraph@0.0.1
  - @editor-clone/remove-format@0.0.1
  - @editor-clone/select-all@0.0.1
  - @editor-clone/style@0.0.1
  - @editor-clone/table@0.0.1
  - @editor-clone/todo-list@0.0.1
  - @editor-clone/typing@0.0.1
  - @editor-clone/undo@0.0.1
