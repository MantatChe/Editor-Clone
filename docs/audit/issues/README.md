<!-- SPDX-License-Identifier: MIT -->

# Audit-derived backlog

_Established: 2026-06-21 — by the post-P23 per-package audit walk_

## Purpose

Tracks problems and follow-ups discovered while reading packages file-by-file
in the post-P23 audit. These are **Reader-facing backlog items**, not specs.

Per `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`:

- These files live in `docs/audit/issues/`, never in `specs/`.
- `specs/` MAY NOT cite or link back to this folder.
- A clean-room implementer who will be a Writer for a future slice must not
  read these files; they may carry phrasing that leaks shape from the audit.

## How to use

When promoting an audit issue into a real phase slice:

1. Open a new file in `specs/phase-<N>/<slice-name>.md`.
2. Restate the requirement in **Reader-authored, marketing-level language**
   only. Do not paste code shape, file names, or function signatures from
   here.
3. The audit issue stays here as historical context for Readers.

## Status legend

| Status  | Meaning                                                                     |
| ------- | --------------------------------------------------------------------------- |
| open    | Discovered, not yet scheduled                                               |
| planned | Has been promoted into a `specs/phase-<N>/` slice — see _Linked spec_ field |
| done    | Scheduled work is complete; the audit observation no longer applies         |
| stale   | Observation outdated (re-audited and refuted)                               |

## Synthesis

See [`priority-backlog.md`](./priority-backlog.md) for the post-walk synthesis: 66 issues grouped by severity, theme, and suggested P24 slice ordering. Read that before consuming the per-issue index below.

## Index

| ID                                                                   | Severity        | Title                                                                                                                              | Status        |
| -------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| [I-001](./I-001-widget-hardening.md)                                 | 🚨 critical     | Widget framework is a 90-LOC skeleton; 9 capabilities missing                                                                      | open          |
| [I-002](./I-002-ui-trio-dropdown-dialog-balloon.md)                  | 🚨 critical     | UI lacks Dropdown / Dialog / BalloonPanel — every feature reinvents them                                                           | open          |
| [I-003](./I-003-table-depth-gaps.md)                                 | 🟧 medium       | Table package missing borders, `<colgroup>`, drag-handle resize, header-row toggle, Office paste                                   | open          |
| [I-004](./I-004-core-engine-controller-types.md)                     | 🏗️ architecture | `core` imports controller types from `engine`; layering inversion                                                                  | open          |
| [I-005](./I-005-density-rule-v2-rollout.md)                          | ⚙️ process      | Density rule v2 landed; per-package walk now complete (script-side tier feedback still pending)                                    | walk complete |
| [I-006](./I-006-misc-followups.md)                                   | 🔧 small        | Locale plurals, Template.if tests, destroyed-editor guards, etc. (7 items)                                                         | open          |
| [I-007](./I-007-ot-matrix-hardening.md)                              | 🏗️ architecture | OT transform matrix: 104 cells use a generic P13 fallback; collaboration-critical edge cases                                       | open          |
| [I-008](./I-008-mutation-drift-recovery.md)                          | 🚨 critical     | `MutationObserver` fires `mutation` events; nothing subscribes. View↔DOM drift goes unrecovered.                                   | open          |
| [I-009](./I-009-mobile-observers-not-wired.md)                       | 🟧 medium       | `MobileSelectionObserver` / `TouchObserver` exported and tested but never wired in editor bootstrap                                | open          |
| [I-010](./I-010-dataprocessor-zero-unit-tests.md)                    | 🚨 critical     | `dataprocessor/` (HTML sanitize + parse + serialize) has zero direct unit tests                                                    | open          |
| [I-011](./I-011-conversion-selection-bridge-split.md)                | 🏗️ architecture | `Conversion` class is 839 LOC; 70% is DOM↔model selection sync. Extract `SelectionBridge`.                                         | open          |
| [I-012](./I-012-engine-hardcodes-feature-element-names.md)           | 🏗️ architecture | Engine selection sync compares `parent.name === 'list'/'listItem'/'paragraph'`; layering violation                                 | open          |
| [I-013](./I-013-headless-anemic-default-plugins.md)                  | 🟧 medium       | `HEADLESS_EDITOR_DEFAULT_PLUGINS` is 11 plugins vs `CLASSIC_EDITOR_PLUGINS`'s 55 — no headings/lists/tables in headless default    | open          |
| [I-014](./I-014-classic-editor-no-plugin-opt-out.md)                 | 🟧 medium       | `ClassicEditor` has no subtractive `removePlugins` config; opt-out requires redeclaring the full list                              | open          |
| [I-015](./I-015-isboldfontweight-duplicated.md)                      | 🟨 minor        | `isBoldFontWeight` duplicated in `basic-styles` and `color`; drift risk                                                            | open          |
| [I-016](./I-016-color-package-upcasts-non-color-attrs.md)            | 🟧 medium       | `color` package secretly upcasts `bold`/`italic`/`underline`/`strikethrough` from CSS `style`; layering smell                      | open          |
| [I-017](./I-017-schema-getvalidranges-missing.md)                    | 🟧 medium       | Engine `Schema.getValidRanges(selection, attrName)` API missing; every attribute command reimplements the filter                   | open          |
| [I-018](./I-018-getselectedblocks-duplicated.md)                     | 🟧 medium       | `getSelectedXBlocks` duplicated across 7+ block-formatting packages; ~350 LOC drift surface                                        | open          |
| [I-019](./I-019-block-formatting-hardcoded-upcast-blocks.md)         | 🟧 medium       | Block-formatting packages hardcode `UPCAST_BLOCKS = ['p','h1'..'h6']`; custom blocks miss upcasts                                  | open          |
| [I-020](./I-020-codeblock-monolith.md)                               | 🟨 minor        | `code-block` is 513-LOC monolith mixing schema/input/highlight/metadata; leaks private engine APIs                                 | open          |
| [I-021](./I-021-todolist-dom-index-mapping.md)                       | 🟧 medium       | `todo-list` click handler maps DOM `<li>` to model by index; fragile under multi-list / transient state                            | open          |
| [I-022](./I-022-link-security-tests-thin.md)                         | 🟧 medium       | `link`'s URL sanitization + decorator attribute filter has 7 tests / 1378 LOC; security-sensitive code needs table-driven coverage | open          |
| [I-023](./I-023-image-selection-walkers-duplicated.md)               | 🟧 medium       | `findSelectedBlockImage` / `findSelectedImage` duplicated 4× across `image` satellite packages                                     | open          |
| [I-024](./I-024-image-style-hard-depends-on-image-resize.md)         | 🏗️ architecture | `image-style` hard-depends on `image-resize` for width sniffing; D-001 opt-in split violated                                       | open          |
| [I-025](./I-025-clipboard-sanitize-tests-thin.md)                    | 🟧 medium       | `clipboard` HTML sanitization boundary under-tested (616 LOC / 1 negative case)                                                    | open          |
| [I-026](./I-026-image-figure-upcast-helpers-duplicated.md)           | 🟧 medium       | `figure` upcast helpers (`hasFigcaption`, `findImgViewElement`) duplicated across 5 conversion modules                             | open          |
| [I-028](./I-028-typing-trigger-textutils-duplicated.md)              | 🟧 medium       | Productivity typing triggers duplicate `collectTextBeforePosition` / code-context helpers (4×)                                     | open          |
| [I-029](./I-029-autoformat-autotexttransform-ordering.md)            | 🟧 medium       | `autoformat` and `auto-text-transform` both rewrite on `change:data` with no ordering contract                                     | open          |
| [I-030](./I-030-mention-popup-fixed-position.md)                     | 🟧 medium       | `mention` contextual popup hard-coded at `(3rem, 3rem)` instead of caret-anchored positioning                                      | open          |
| [I-031](./I-031-find-cross-block-matches-untested.md)                | 🟧 medium       | `find-and-replace` flat root text index allows cross-block false matches; 7 tests / 1,596 LOC                                      | open          |
| [I-032](./I-032-show-blocks-omits-table-list-labels.md)              | 🟧 medium       | `show-blocks` CSS label rules omit tables, lists, and plugin-defined block elements                                                | open          |
| [I-034](./I-034-pagination-ignores-page-break.md)                    | 🟧 medium       | `pagination` overlay ignores `pageBreak` model inserts; print-preview misleading when both load                                    | open          |
| [I-035](./I-035-resize-width-utils-duplicated.md)                    | 🟧 medium       | `media-embed-resize` and `image-resize` duplicate ~95 LOC of width/style resize math                                               | open          |
| [I-036](./I-036-model-observers-unthrottled.md)                      | 🟧 medium       | Page-management + metadata plugins do full-document recomputation on every `change:data` (no rAF/debounce)                         | open          |
| [I-037](./I-037-media-embed-url-normalization-gaps.md)               | 🟧 medium       | `media-embed`'s `normalizeMediaUrl` weaker than `link` URL policy (no length cap, accepts `//host`)                                | open          |
| [I-041](./I-041-upload-adapter-validation-triplicated.md)            | 🟧 medium       | Upload adapters triplicate `assertAllowedImage` (MIME + size) across three packages                                                | open          |
| [I-042](./I-042-uploadcare-like-missing-abort.md)                    | 🟧 medium       | `upload-adapter-uploadcare-like` omits `abort()`; provider FileReader path is non-cancellable                                      | open          |
| [I-043](./I-043-asset-manager-no-upload-size-cap.md)                 | 🟧 medium       | `asset-manager` asset upload has no byte cap or MIME allowlist                                                                     | open          |
| [I-044](./I-044-import-word-unbounded-file-buffer.md)                | 🟧 medium       | `import-word` buffers entire DOCX and base64-encodes client-side with no size guard                                                | open          |
| [I-045](./I-045-ai-chat-security-tests-thin.md)                      | 🟧 medium       | `ai-chat` prompt assembly + streaming UI under-tested (7 tests / 1,364 LOC)                                                        | open          |
| [I-046](./I-046-ai-no-prompt-injection-pii-guards.md)                | 🟧 medium       | AI feature packages send raw document content to providers without prompt-injection / PII guards                                   | open          |
| [I-048](./I-048-contextual-toolbar-lifecycle-duplicated.md)          | 🟧 medium       | Contextual / floating / block toolbar trio duplicates ~350+ LOC of mount/sync/lifecycle logic                                      | open          |
| [I-049](./I-049-gap-cursor-private-renderer-bridge.md)               | 🟧 medium       | `gap-cursor` depends on private `_getRenderer` / `_domElement` view APIs for DOM hit-testing                                       | open          |
| [I-050](./I-050-block-selection-no-pointer-path.md)                  | 🟧 medium       | `block-selection` is keyboard-only — no click/tap selection path; commands undiscoverable                                          | open          |
| [I-051](./I-051-drag-handle-mouse-only.md)                           | 🟧 medium       | `drag-handle` is mouse-only — no PointerEvent / touch reorder path; mobile/a11y gap                                                | open          |
| [I-052](./I-052-invisible-characters-overlay-tests-thin.md)          | 🟧 medium       | `invisible-characters` DOM overlay controller under-tested (5 tests / 1184 LOC)                                                    | open          |
| [I-053](./I-053-math-katex-preview-tests-thin.md)                    | 🟧 medium       | `math` KaTeX preview / DOM insertion paths under-tested (6 tests / 1480 LOC)                                                       | open          |
| [I-054](./I-054-contextual-toolbar-widget-registry-hardcoded.md)     | 🟧 medium       | `contextual-toolbar` hardcodes widget model registry — no schema-driven discovery                                                  | open          |
| [I-055](./I-055-block-toolbar-upcast-blocks-hardcoded.md)            | 🟧 medium       | `block-toolbar` hardcodes block-link upcast to `p` + `h1–h6` (I-019 pattern recurrence)                                            | open          |
| [I-056](./I-056-builder-preview-session-ignores-resolved-plugins.md) | 🟧 medium       | `builder-preview` `BuilderPreviewSession` resolves features but mounts default `HeadlessEditor` anyway                             | open          |
| [I-057](./I-057-vue-adapter-duplicate-orphan-modules.md)             | 🟧 medium       | `vue` adapter ships ~300 LOC of duplicate `HeadlessEditorEditable` + orphan context/composable modules                             | open          |
| [I-058](./I-058-diagnostics-dead-recorder-module.md)                 | 🟧 medium       | `diagnostics` ships unused alternate `DiagnosticsRecorder` in `diagnosticsrecorder.ts`                                             | open          |
| [I-059](./I-059-builder-dual-resolver-export-pipelines.md)           | 🟧 medium       | Builder stack runs dual resolver/analysis/export APIs on different manifest registries                                             | open          |
| [I-060](./I-060-builder-preview-dead-builderpreview-module.md)       | 🟩 low          | `builder-preview` ships dead duplicate `builderpreview.ts` mirroring `index.ts`                                                    | open          |
| [I-063](./I-063-ghs-attribute-allowlist-never-enforced.md)           | 🚨 critical     | `general-html-support`: attribute/class/style allowlist declared but never enforced — false security boundary                      | open          |
| [I-064](./I-064-html-embed-insert-bypasses-sanitizer.md)             | 🚨 critical     | `html-embed` command insert bypasses dataprocessor sanitization — stored XSS via `getData()`                                       | open          |
| [I-065](./I-065-source-editing-xss-tests-thin.md)                    | 🟧 medium       | `source-editing` HTML apply path lacks XSS negative tests; enhanced validation is script-only                                      | open          |
| [I-066](./I-066-markdown-gfm-link-href-unhardened.md)                | 🟧 medium       | `markdown-gfm` link href serialization bypasses URL hardening; no XSS negative tests                                               | open          |
| [I-067](./I-067-full-page-html-head-unsanitized.md)                  | 🏗️ architecture | `full-page-html` `<head>` envelope bypasses body sanitizer with no trust-boundary docs                                             | open          |
| [I-068](./I-068-html-comment-breakout-via-double-hyphen.md)          | 🚨 critical     | `html-comment` serializer allows `-->` breakout into live markup — HTML injection                                                  | open          |
| [I-069](./I-069-realtime-broadcasts-undo-redo.md)                    | 🔴 high         | `real-time-collaboration` broadcasts local undo/redo to peers — divergent multi-user state                                         | open          |
| [I-070](./I-070-collab-pending-not-resubmitted-on-reconnect.md)      | 🟧 medium       | `collaboration-core` does not re-emit unacked pending operations after reconnect                                                   | open          |
| [I-071](./I-071-realtime-collaboration-tests-thin.md)                | 🟧 medium       | `real-time-collaboration` integration layer under-tested (2 tests / 531 LOC)                                                       | open          |
| [I-072](./I-072-comment-anchor-structural-edits-untested.md)         | 🟧 medium       | `comments` marker anchor stability through structural edits has zero tests                                                         | open          |
| [I-073](./I-073-revision-history-unbounded-snapshots.md)             | 🟧 medium       | `revision-history` in-memory revision store has no retention cap or GC — unbounded heap growth                                     | open          |
| [I-074](./I-074-marker-overlay-editing-duplicated.md)                | 🏗️ architecture | `comments` + `track-changes` duplicate marker-editing overlay layer (data boundaries, downcast wrap/unwrap)                        | open          |

## Discovered-by traceability

Each issue's "Discovered by" field cites the per-package audit that surfaced it
(e.g. `docs/audit/per-package/widget.md`). This is a soft assertion, not a
spec link.
