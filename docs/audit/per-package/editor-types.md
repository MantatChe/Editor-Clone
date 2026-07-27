<!-- SPDX-License-Identifier: MIT -->

# Editor types — `classic-editor` / `headless-editor` / `static-renderer`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of three sibling packages that together form the "editor entry point" layer.

## Headline

| Package           |           Source |                                                                  Tests | Auto-tier | After deep-read                                               |
| ----------------- | ---------------: | ---------------------------------------------------------------------: | --------- | ------------------------------------------------------------- |
| `classic-editor`  | 8 files, 620 LOC | 42 (only **7 about the editor itself**, rest are CI gate-script tests) | 🟧        | **🟧** ✅                                                     |
| `headless-editor` | 2 files, 421 LOC |                                                                      5 | 🟥        | **🟧** ↑                                                      |
| `static-renderer` |  2 files, 46 LOC |                                                                      3 | 🟥        | 🟥 ✅ (appropriately thin — 46 LOC is a one-function wrapper) |

The 🟥 → 🟧 promotion of `headless-editor` is significant: 421 LOC of actual editing-runtime logic is mis-flagged as "thin" by the metric. Static-renderer truly is a one-function wrapper around HeadlessEditor and tier 🟥 is correct.

**The big finding: 4 of the 6 marketing editor types are missing** (`InlineEditor` / `BalloonEditor` / `DecoupledEditor` / `MultiRootEditor`). `ClassicEditor` and `HeadlessEditor` cover the "toolbar + box" and "host-managed" cases respectively; the other four lifestyles (toolbar floats with selection, decoupled toolbar+editable, multiple roots in one document) are not packaged.

## File-by-file inventory

### `classic-editor` (8 files, 620 LOC)

| File                     | LOC | Purpose                                                                                                                                                                             |
| ------------------------ | --: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`               |  12 | Re-exports                                                                                                                                                                          |
| `classiceditor.ts`       | 182 | `ClassicEditor extends Editor` — DOM mount, observer wiring, clipboard/drag DOM bridge, `create()` factory with 3-shape input                                                       |
| `classiceditorui.ts`     |  63 | `ClassicEditorUI extends EditorUI` — toolbar component resolution, focus tracker, escape-to-editable handler                                                                        |
| `classiceditoruiview.ts` |  73 | `ClassicEditorUIView` — toolbar-on-top layout; `<div ck ck-content ck-editor__editable>` with `whiteSpace: pre-wrap` + spellcheck/autocorrect/autocapitalize/autocomplete all `off` |
| `plugins.ts`             | 111 | `CLASSIC_EDITOR_PLUGINS` — hardcoded **55-plugin** default set                                                                                                                      |
| `developerplugins.ts`    |  34 | `DEVELOPER_PLUGINS` — CLASSIC + 11 productivity plugins for the developer playground                                                                                                |
| `defaulttoolbar.ts`      | 123 | `DEFAULT_TOOLBAR_ITEMS` (27 items) + `DEVELOPER_TOOLBAR_ITEMS` (~75 items two-row)                                                                                                  |
| `developerconfig.ts`     |  20 | Frozen heading config (h1–h6) for playground/E2E                                                                                                                                    |

### `headless-editor` (2 files, 421 LOC)

| File                | LOC | Purpose                                                                                                                                                                                                                                                                                                |
| ------------------- | --: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`          |  16 | Re-exports                                                                                                                                                                                                                                                                                             |
| `headlesseditor.ts` | 405 | `HeadlessEditor extends Editor` — toolbar-free runtime; `installHeadlessDomRuntime()` autoload of happy-dom; `attachEditable(el)`/`detachEditable()` with managed-attribute backup/restore; framework-friendly `subscribeToContentChanges` / `subscribeToSelectionChanges` / `subscribeToCommandState` |

### `static-renderer` (2 files, 46 LOC)

| File                | LOC | Purpose                                                                                                                                                  |
| ------------------- | --: | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`          |   4 | Re-exports                                                                                                                                               |
| `staticrenderer.ts` |  41 | `renderHtml(data, options)` one-shot HTML → HTML render through a detached HeadlessEditor; `renderEditorHtml(editor)` trivial `editor.getData()` wrapper |

## Non-obvious correctness

### `ClassicEditor`

- **`whiteSpace: pre-wrap`** on the editable: comment explicitly cites "HTML/CSS collapses repeated ordinary spaces visually even though the model and DOM text node contain every inserted space." Visual fidelity for typing.
- **Spell-check / autocorrect / autocapitalize / autocomplete all `off` by default**: comment justifies it as "OS/browser text services can otherwise turn repeated spaces into punctuation (e.g. `.` / `。`) and feed that as `beforeinput` data even though the user only pressed Space." Higher-level autocorrect lives in feature packages.
- **`role="textbox"` + `aria-multiline="true"`** on editable: minimum WAI-ARIA for a rich text region.
- **3-shape `create()` signature**: accepts `HTMLElement` (extract innerHTML), `string` (use as initial data), or `ClassicEditorConfig` (full config object). Replaces the source element on render if it's an HTMLElement.
- **`forceRender()` after observer mount**: ensures the initial model state lands in the DOM before any user interaction.
- **DOM event bridging**: 3 clipboard + 4 drag events forwarded to `viewDoc.fire(name, event)` — feature packages subscribe to the view bus, not raw DOM.
- **`destroy()` removes the editor chrome but does NOT restore the source element**: the input `<div>` is replaced by `editor.ui.view.element` at create time and `destroy()` just calls `super.destroy()`. Discovered later in gaps.

### `HeadlessEditor`

- **`installHeadlessDomRuntime` lazy-loads `happy-dom`** in Node when `DOMParser` is undefined; module-level `domRuntimePromise` caches the install. Allows server-side rendering and Vitest unit tests to share one DOM polyfill.
- **`EDITABLE_MANAGED_ATTRIBUTES` backup/restore**: when `attachEditable(el)` is called on an existing DOM element, the 6 attributes the editor is about to overwrite (`contenteditable`, `spellcheck`, `role`, `aria-multiline`, `aria-label`, `data-editor-clone-headless-mounted`) are snapshotted; `detachEditable()` restores or removes each one. Honors host-side ownership of the element.
- **Framework-friendly subscription API**: `subscribeToContentChanges`, `subscribeToSelectionChanges`, `subscribeToCommandState` — each returns an unsubscribe fn, accepts `{emitInitial: true}` for React/Vue useEffect patterns. Avoids the host having to learn the internal Emitter/Observable taxonomy.
- **`getCommandState(name)` synchronous read**: returns `{name, command, isEnabled, value}` snapshot. The framework-side hook reads this once on render then subscribes for updates.
- **`detachEditable()` is reattachable**: editor instance survives detach; can re-`attachEditable(differentElement)` later. The model/conversion/data state is preserved across mount/unmount cycles.
- **Same 6-observer set as `ClassicEditor`**: `Key / Input / Composition / Focus / Selection / Mouse` — and **the same I-009 finding applies**: `MobileSelectionObserver` and `TouchObserver` are not wired here either.

### `StaticRenderer`

- **One-shot lifecycle**: `renderHtml` creates a HeadlessEditor, calls `getData()`, calls `editor.destroy()` in a `finally`. No leak even if `onEditorCreated` throws.
- **`onEditorCreated` escape hatch**: lets the caller mutate the editor before serialization (e.g. apply transformations, run commands). Slim API surface, exactly enough for the use case.
- **`StaticRenderableEditor` interface = `{ getData(): string }`**: anything with a `getData()` method works with `renderEditorHtml`. Probably over-engineered — most callers will pass a HeadlessEditor directly.

## Sub-feature checklist (main audit `Editor types` row)

| Editor type                                                | Status | Notes                                                                                          |
| ---------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| `ClassicEditor` (toolbar above, box)                       | ✅     | 55-plugin default set                                                                          |
| `HeadlessEditor` (API-only / framework-friendly)           | ✅     | DOM polyfill autoload, reattachable mount                                                      |
| `StaticRenderer` (HTML → HTML, no edit)                    | ✅     | One-shot through detached HeadlessEditor                                                       |
| `InlineEditor` (no chrome, edit in-place)                  | ❌     | Not packaged                                                                                   |
| `BalloonEditor` (floating toolbar on selection)            | ❌     | Not packaged. **Pairs with I-002** (no `BalloonPanelView`)                                     |
| `DecoupledEditor` (host-controlled toolbar+editable)       | ❌     | Not packaged                                                                                   |
| `MultiRootEditor` (multiple editing regions, one document) | ❌     | Not packaged. **`Document` supports multi-root**; the missing piece is the editor-type wrapper |

## Real gaps

### ClassicEditor

1. **DEFAULT_PLUGINS is 55 imports hardcoded** — couples `classic-editor` to nearly every feature package in the repo. A broken feature package = ClassicEditor won't bootstrap. **No opt-out API** (`withoutPlugins([...])`, `disablePlugin(name)`). Users wanting a minimal editor have to redeclare the full list.
2. **`spellcheck="false"` is hardcoded with no config override**. Many production hosts want spellcheck on; the current "off by default for deterministic typing" stance is defensible but should be configurable. No `editor.config.set('spellcheck', true)` path exists.
3. **`destroy()` doesn't restore the source element**. When `create(htmlElement)` is called, the source `<div>` is `replaceWith`'d by the editor chrome. After `destroy()`, the source is gone — re-mounting requires the host to keep a separate reference. Compare to HeadlessEditor's `EDITABLE_MANAGED_ATTRIBUTES` backup/restore, which is the right pattern.
4. **No initial focus**: `forceRender()` runs but `editable.focus()` doesn't. Users have to click to start typing. Trivial to add but currently missing.
5. **No CSS / theming**: emits `ck`, `ck-content`, `ck-editor__editable` classes but ships no stylesheet. Host has to import CSS from… somewhere (no `style.css` discovered in the package).
6. **Only 7 direct unit tests** for the flagship editor entry point. 35 of the 42 test cases are about CI infrastructure (`browser-gate-scripts.test.ts` (28) + `workspace-test-scripts.test.ts` (7)). The editor itself has 7 cases covering mount/attributes/cleanup. Light.
7. **Hardcoded 6-observer set duplicated with HeadlessEditor** (lines 101–114 of `classiceditor.ts`, lines 314–327 of `headlesseditor.ts`). Same observer list, same gaps (`MobileSelectionObserver` / `TouchObserver` not wired — see I-009). Should be a shared helper.

### HeadlessEditor

1. **`HEADLESS_EDITOR_DEFAULT_PLUGINS` is only 11 plugins** (Paragraph/Bold/Italic/Underline/Strikethrough/Subscript/Superscript/Code editing + Undo + Typing + Enter). No `HeadingEditing`, no `ListEditing`, no `ImageEditing`, no `LinkEditing`, no `TableEditing`. A user wanting a "full headless editor" has to manually import 30+ `*Editing` classes. **No parallel to `CLASSIC_EDITOR_PLUGINS`**. Filing as **candidate I-013**.
2. **`installHeadlessDomRuntime` is process-global**: writes happy-dom onto `globalThis`, can't be opt-out per editor. Two simultaneous HeadlessEditor instances in different DOM realms not supported in Node.
3. **No "editable changed" event**: when `attachEditable`/`detachEditable` runs, plugins that depend on the editable's DOM (e.g. floating toolbar) get no signal. They'd have to listen to `editor.editing.view.attachRenderer` indirectly.
4. **`subscribeToContentChanges` calls `getData()` on every `change:data`**: each `getData()` does a full downcast + serialize, which is **O(N)** in document size. For documents with frequent typing in a large doc, this is wasteful — subscribers that just want "doc changed, version N" don't need the serialized HTML on every event. A `subscribeToVersionChanges` variant returning just `version` numbers would let hosts pull HTML only when needed.
5. **Single editable only**: `_editableElement` is single. Multi-editable scenarios (sidebar + main, two-pane diff editor) need multiple HeadlessEditor instances even though `Document` itself supports multi-root.
6. **5 unit tests total** for what should be the foundation of all future non-toolbar editor types. Light.

### StaticRenderer

1. **3 tests is a smoke test, not a regression net**. For a function that bridges into HeadlessEditor on every call, more coverage of edge cases (empty input, malformed HTML, sanitization edge cases, plugin failures) would be welcome.
2. **No streaming or chunked render**: loads entire input string into memory, parses through DOMPurify, walks the tree, serializes. For multi-megabyte documents (build-time site generation), would be unworkable. Currently fine for the target use case (one document, run at build time).
3. **No SSR / framework integration**: no React, Vue, or Solid component for "render this HTML server-side as a preview". Each framework adapter package would have to ship its own `<EditorPreview html={...} />`.
4. **`StaticRenderableEditor` interface is just `{ getData(): string }`**: trivially satisfied, probably never useful as a separate type. Could be simplified to just take `HeadlessEditor`.

## Architectural observation

**HeadlessEditor is the right abstraction**. ClassicEditor and (eventually) Inline/Balloon/Decoupled/MultiRoot editors should all be wrappers around HeadlessEditor that add their specific UI shell. Currently, ClassicEditor extends `Editor` directly and reimplements the 6-observer mount, clipboard wiring, and drag wiring inline. The duplicated 25-line observer-mount block in both files is the smoking gun.

A future refactoring slice: extract a shared `MountObservers(editor, editable)` helper into `engine.view` (or a new `engine.controller.editor-mount`), have both ClassicEditor and HeadlessEditor consume it. Pairs naturally with **I-009** (mobile observer wiring) since that's exactly the kind of gap that gets fixed in one place when there's only one place.

## Verdict

- `classic-editor`: **🟧** — feature-complete, defensible defaults (spellcheck off, pre-wrap), but **only 7 direct tests** and 55-plugin coupling means brittleness. Filing **candidate I-014** (plugin-list opt-out API).
- `headless-editor`: **🟧** — well-engineered subscription API, attach/detach symmetry, but **anemic default plugin list** (I-013) and only 5 tests.
- `static-renderer`: 🟥 by metric, appropriate by purpose — 46 LOC for a one-function wrapper is the right size.

Two candidate new issues from this batch: I-013 (anemic headless default plugins) + I-014 (no plugin opt-out for ClassicEditor). Will file with the next batch close.
