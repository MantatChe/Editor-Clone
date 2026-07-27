<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/engine` — view layer

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Sibling docs: `engine-model.md`, `engine-model-operation.md`, `engine-controller.md`.

## Headline

View layer scope: **35 source files, ~5,008 LOC, 116 test blocks** (`describe`/`it`/`test` in `tests/view/`). After deep-read: **🟩 — browser-correctness-heavy and substantially engineered**. The renderer + `DomConverter` + `nativedomselection` trio is the real product: incremental dirty-marking DOM sync, IME composition guards, caret restoration, and `beforeinput` target-range mapping. The honest downgrade: **mutation drift is detected but never recovered** (`MutationObserver` fires into the void), and **`MobileSelectionObserver` / `TouchObserver` are exported but not wired** in editor bootstrap.

## File-by-file inventory

### `packages/engine/src/view/` (26 files, ~4,269 LOC)

| File                    | LOC | Purpose                                                                                                                                                                                                                                                          |
| ----------------------- | --: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`              |  39 | Public namespace exports — tree nodes, writers, converter, renderer, all observers                                                                                                                                                                               |
| `document.ts`           | 252 | `ViewDocument` — multi-root map, dirty queues (`text`/`attributes`/`children`), `change()`/`enqueueChange()` with single outer render, `isComposing`/`isRendererOutput`/`userInitiatedSelection` flags, observer registry, renderer attach/detach                |
| `renderer.ts`           | 662 | **Incremental DOM sync engine** — drains dirty markers, `_syncText`/`_syncAttributes`/`_syncChildren`, positional DOM slot reuse for fresh ViewText/AttributeElement, selection write with equality guard + rAF caret confirm, `forceRender()` full-tree rebuild |
| `domconverter.ts`       | 395 | View ↔ DOM bidirectional converter — bind-back (`_domText`/`_domElement`), filler `<br data-editor-clone-filler>` vs ZWSP, void-tag → `EmptyElement`, lossy round-trip documented, `viewPositionToDom` with text-node boundary binding                              |
| `nativedomselection.ts` | 782 | DOM selection → view selection bridge — `readNativeSelectionToViewSelection`, `readBeforeInputTargetToViewSelection` (`getTargetRanges`), `resolveBeforeInputViewSelection`, widget object selection, whitespace/trailing-snap heuristics                        |
| `downcastwriter.ts`     | 226 | Model-downcast mutation API — element factories, `wrap`/`unwrap`, marks dirty on parent for structural ops                                                                                                                                                       |
| `writer.ts`             | 160 | Presentational view writer — same dirty-marking contract; marks **parent** on insert/remove (not child)                                                                                                                                                          |
| `observer.ts`           |  83 | Abstract `Observer` base — `delegateEvents` → `ViewDocument` bus, enable/disable lifecycle                                                                                                                                                                       |
| `node.ts`               |  87 | `ViewNode` base — `_uiKey`, abstract `type`/`offsetSize`                                                                                                                                                                                                         |
| `element.ts`            | 139 | `ViewElement` — children, attributes, `_domElement` binding                                                                                                                                                                                                      |
| `text.ts`               |  47 | `ViewText` — `_domText` binding, `_setData`                                                                                                                                                                                                                      |
| `position.ts`           |  68 | `ViewPosition` + `viewPositionContribution()` — text length vs structural slot vs attribute transparency                                                                                                                                                         |
| `range.ts`              |  61 | `ViewRange` — paired positions                                                                                                                                                                                                                                   |
| `selection.ts`          |  59 | Free `ViewSelection`                                                                                                                                                                                                                                             |
| `documentselection.ts`  |  44 | `ViewDocumentSelection` — bound selection on view document                                                                                                                                                                                                       |
| `documentfragment.ts`   |  68 | `ViewDocumentFragment` — detached container                                                                                                                                                                                                                      |
| `treewalker.ts`         |  85 | Depth-first walker (`elementStart`/`text`/`elementEnd`)                                                                                                                                                                                                          |
| `domcaret.ts`           |  69 | Character-offset caret restore (`restoreDomCaretAtCharOffset`) — cross-browser fix after programmatic `Text.data` mutation                                                                                                                                       |
| `matcher.ts`            |  45 | `Matcher.byName`/`byText`/`byAll` — upcast/downcast routing helpers                                                                                                                                                                                              |
| `styleattribute.ts`     |  18 | `setMergedStyleAttribute` — inline style merge helper                                                                                                                                                                                                            |
| `containerelement.ts`   |  19 | Structural block/inline container (`<p>`, `<blockquote>`, …)                                                                                                                                                                                                     |
| `attributeelement.ts`   |  32 | Inline formatting wrapper with `_priority` nesting order                                                                                                                                                                                                         |
| `emptyelement.ts`       |  18 | Void/self-closing (`<br>`, `<img>`, …)                                                                                                                                                                                                                           |
| `uielement.ts`          |  21 | Plugin-owned DOM — renderer skips subtree reconciliation                                                                                                                                                                                                         |
| `rawelement.ts`         |  28 | Opaque wrapper around live DOM node (`_domValue`) — renderer skips reconciliation                                                                                                                                                                                |
| `editableelement.ts`    |  28 | Root/nested contenteditable — ARIA defaults, `_domEditRoot`                                                                                                                                                                                                      |

### `packages/engine/src/view/observer/` (9 files, ~739 LOC)

| File                         | LOC | Purpose                                                                                                                                             |
| ---------------------------- | --: | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inputobserver.ts`           | 143 | `beforeinput`/`input` — sync selection before typing handlers; suppresses composition duplicate input types; paste/cut capture sync                 |
| `selectionobserver.ts`       | 149 | Native `selectionchange` → view (microtask-deferred); pointer-down/up immediate sync; composition + renderer-output guards; widget click prevention |
| `compositionobserver.ts`     |  93 | Sole writer of `isComposing`; defensive open on stray `compositionupdate`; `render()` on `compositionend`                                           |
| `mutationobserver.ts`        |  65 | Native `MutationObserver` wrapper — fires `mutation` events; `flush()` discards engine-driven records                                               |
| `keyobserver.ts`             |  59 | `keydown`/`keyup` relay; marks `userInitiatedSelection` on arrow/home/end keys                                                                      |
| `mobileselectionobserver.ts` |  55 | rAF-debounced `selectionchange` for mobile — **not wired in editor bootstrap**                                                                      |
| `touchobserver.ts`           |  85 | Touch event relay — **not wired in editor bootstrap**                                                                                               |
| `mouseobserver.ts`           |  48 | `mousedown`/`mouseup`/`click` relay                                                                                                                 |
| `focusobserver.ts`           |  42 | `focus`/`blur` capture on editable                                                                                                                  |

### `packages/engine/tests/view/` (5 files, ~2,345 LOC)

| File                            |   LOC | Purpose                                                                                                                           |
| ------------------------------- | ----: | --------------------------------------------------------------------------------------------------------------------------------- |
| `document.test.ts`              | 1,184 | ViewDocument, Writer, DomConverter, Renderer, observers, composition, P0-S06 r2 regression bundle                                 |
| `nativedomselection.test.ts`    |   927 | `readNativeSelectionToViewSelection`, `readBeforeInputTargetToViewSelection`, `resolveBeforeInputViewSelection`, widget selection |
| `position-contribution.test.ts` |   166 | Offset arithmetic for mixed node types                                                                                            |
| `domcaret.test.ts`              |    36 | Caret restore by character offset                                                                                                 |
| `styleattribute.test.ts`        |    32 | Style merge helper                                                                                                                |

## Non-obvious correctness

- **Dirty-marking coordinate contract**: structural mutations mark the **parent** for `children` sync, not the inserted/removed child. Text mutations mark the `ViewText` for `_syncText`. Getting this wrong routes text through `_syncChildren` (no-op for leaves) — explicitly tested as B4.
- **Incremental render, catastrophic `forceRender`**: normal `render()` drains dirty queues only; `forceRender()` wipes `_domRoot` children and rebuilds from view tree — used after composition and by `EditingController` for init/recovery. Composition blocks incremental render but queues dirty markers.
- **Renderer-output loop guard**: `ViewDocument._isRendererOutput` is set for the entire render pass; `SelectionObserver` snapshots this at `selectionchange` dispatch time and skips the microtask if true — prevents DOM→view caret rewind while `Text.data` is being patched (#64–#73 class of bugs).
- **Positional DOM slot reuse**: when downcast mints fresh `ViewText`/`AttributeElement` every keystroke (`_insertExtendText` + `writer.wrap`), renderer rebinds existing DOM Text/element at the same index instead of replacing — without this, Blink/WebKit caret jumps every frame. Includes `_collectExistingBindings` so reuse never steals a sibling's DOM node.
- **Explicit rejection of prefix/suffix trim** in `_syncChildren`: comment documents the failure mode where suffix-matching deletes the wrong node on middle deletion (`A B X C D` → remove `X`).
- **IME ownership model**: `CompositionObserver` is the sole writer of `isComposing`; `InputObserver` dedupes `insertCompositionText`/`deleteCompositionText`; `SelectionObserver` and `Renderer._renderSelection` read-only suppress; Chrome Android defensive open on stray `compositionupdate`.
- **`InputObserver` sync-before-`beforeinput`**: SelectionObserver's microtask is too late — typing reads stale model caret unless `resolveBeforeInputViewSelection` runs synchronously using `getTargetRanges()`.
- **Filler abstraction**: WebKit/Blink get `<br data-editor-clone-filler>`; Gecko gets ZWSP; `domToView` collapses both to empty `ViewText` so model never learns about presentational fillers.
- **`viewPositionToDom` binds to text nodes**: caret positions inside text map to `(Text, charIndex)` not element boundaries — keeps round-trip stable with native selection API.
- **Caret confirm rAF**: after text sync + selection write, `_confirmCaretVisual` re-applies caret by root-relative character offset on next frame — addresses painted-vs-logical caret lag in Blink/WebKit.

## Sub-feature checklist

| Sub-feature                              | Status | Notes                                                                                               |
| ---------------------------------------- | ------ | --------------------------------------------------------------------------------------------------- |
| View tree (node/element/text subtypes)   | ✅     | Container / Attribute / Empty / UI / Raw / Editable taxonomy implemented                            |
| ViewPosition / ViewRange / ViewSelection | ✅     | `viewPositionContribution` distinguishes text width vs structural slots                             |
| DomConverter (view ↔ DOM)                | ✅     | Bind-back, fillers, lossy round-trip documented                                                     |
| Renderer (incremental DOM sync)          | ✅     | Dirty-marking; not a virtual-DOM diff — positional reconcile                                        |
| Renderer (`forceRender` full rebuild)    | ✅     | Bypasses composition guard                                                                          |
| DowncastWriter                           | ✅     | `wrap`/`unwrap`; dirty propagation                                                                  |
| ViewWriter (presentational)              | ✅     | Same dirty contract as downcast                                                                     |
| Mutation observer                        | 🟧     | Native observer + `flush()` wired in renderer; **`mutation` events have no consumer/recovery path** |
| Selection observer (DOM → view)          | ✅     | Microtask defer + pointer sync + guards                                                             |
| Composition observer (IME)               | ✅     | Single-writer flag; defensive Android open                                                          |
| Input observer (`beforeinput`)           | ✅     | Sync selection; composition dedup                                                                   |
| Caret restore (`domcaret`)               | ✅     | Character-offset based                                                                              |
| Observer → ViewDocument delegation       | ✅     | `delegateEvents` pattern; tested in P0-S06 r2                                                       |
| Multi-root view rendering                | 🟧     | `ViewDocument.roots` is a Map, but `Renderer` hardcodes `'main'` and single `_domRoot`              |
| Mobile selection observer                | ❌     | Exported; not registered in `ClassicEditor` / `HeadlessEditor` bootstrap                            |
| Touch observer                           | ❌     | Same — exported, unwired                                                                            |
| TreeWalker / Matcher                     | ✅     | Minimal but present                                                                                 |

## Real gaps

1. **No mutation drift recovery** — `MutationObserver` fires `mutation` on the view document, but nothing in the repo subscribes (grep: only the unit test). Spell-check underlines, browser extensions, or uncancelled native edits can desync view↔DOM with no automatic re-sync. Renderer `flush()` prevents false positives from engine writes, but the inbound path is missing entirely. **Candidate for new I-008.**
2. **`MobileSelectionObserver` and `TouchObserver` are dead exports** — present in `view/index.ts` and instantiation-tested, but `ClassicEditor` / `HeadlessEditor` only wire Key, Input, Composition, Focus, Selection, Mouse. Mobile-specific selection debouncing and touch relay never run in production. **Candidate for new I-009** (or fold into I-008 backlog).
3. **`Renderer._tryReuseDomTextSlot` is dead code** — defined at end of `renderer.ts` but never called; superseded by `_tryReuseDomSlot`. Misleading for readers.
4. **Single-DOM-root renderer** — `attachTo`/`forceRender`/`_domRoot` assume one contenteditable bound to `'main'`. Nested editables (`EditableElement.createEditableElement`) exist in the type system but the renderer has no per-root attach map. Multi-root editors (split panes, side-by-side) need architectural extension.
5. **`AttributeElement._priority` is unrecoverable from DOM** — documented in `DomConverter` JSDoc, but no test asserts that upcast-then-downcast of nested `<strong><em>` loses priority ordering. Conversion layer must reconstitute subtypes; foot-gun for custom upcasters.
6. **`RawElement` reconciliation skip is untested** — `UIElement` skip is tested (B3 in `document.test.ts`); `RawElement` follows the same `_syncChildren` early-return path but has no dedicated test.
7. **No dedicated `InputObserver` integration test with real `DomConverter` + selection sync before typing** — I2 composition dedup is tested; the synchronous `_syncSelectionFromDom` path is covered indirectly via `nativedomselection.test.ts` but not end-to-end through `InputObserver` → model bridge.
8. **`enqueueChange` during composition** — dirty markers accumulate while `isComposing`, but no test verifies `CompositionObserver`'s `compositionend` → `render()` drains a queue built from enqueued changes mid-IME.

## Test coverage (116 blocks in `tests/view/`)

5 files; **`it`/`test` case count: 95** (64 in `document.test.ts`, 20 in `nativedomselection.test.ts`, remainder in helpers).

| Area                                                                        | Coverage                                                    |
| --------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `ViewDocument.change()` / dirty marking / enqueueChange single-render       | Strong — `document.test.ts`                                 |
| Renderer incremental sync (`_syncText`, `_syncChildren`, `_syncAttributes`) | Strong — explicit B3/M2/M3 cases                            |
| Composition guard (render skip, flag ownership, I2/I6)                      | Strong                                                      |
| `DomConverter` fillers + round-trip                                         | Moderate — happy paths in `document.test.ts`                |
| `nativedomselection` / `beforeinput` target ranges                          | Strong — dedicated 927-LOC file                             |
| Observers (Selection, Input dedup, delegation)                              | Moderate — behaviour tests, not full DOM integration        |
| `MutationObserver`                                                          | Minimal — `isEnabled` gate only; no recovery scenario       |
| `MobileSelectionObserver` / `TouchObserver`                                 | Instantiation only                                          |
| `RawElement`                                                                | None                                                        |
| Multi-root renderer                                                         | None                                                        |
| Positional DOM slot reuse (`_tryReuseDomSlot`)                              | Implicit via inline-wrapper B3 test; no isolated reuse case |

Untested areas that matter most: mutation recovery (doesn't exist), mobile observer wiring, multi-root attach, dead-code path cleanup.

## Verdict

**🟩 — dense, browser-aware, and production-viable for the single-root classic editor path.** The renderer and native-selection bridge are the standout engineering. The tier would drop to 🟧 if mutation drift recovery were a hard requirement for ship — today it is detect-only infrastructure with no handler.
