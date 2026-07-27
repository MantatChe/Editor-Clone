<!-- SPDX-License-Identifier: MIT -->

# Priority backlog — synthesis of all 66 audit issues

_Generated: 2026-06-21 — close-out of the post-P23 per-package audit walk_

## Compliance

This is a synthesis doc, not a spec. It rolls up issues catalogued in
[`README.md`](./README.md) (the per-issue index) by severity, theme, and suggested
ordering. Inputs are strictly intra-repo (each cited issue file is itself
intra-repo evidence per `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`).
This doc MUST NOT be cited from `specs/`. Writers acting on P24 slices should
re-derive acceptance criteria from product behavior, not from this synthesis.

## Headline

- **66 issues** filed across 28 per-package audits.
- Severity mix: **3 critical** (all stored-XSS in HTML I/O), **1 high** (collab undo broadcast), **57 medium**, **3 architecture-only**, **1 low**, **1 minor**.
- **Cross-cutting clusters** dominate: 9 of 66 issues are direct duplications across packages; 8 more are "hardcoded element lists" or "private-API leakage" variations. Together that's ~26% of the backlog driven by missing shared abstractions in `engine` / `core` / `ui`.

## Tier 1 — must-fix before any P-slice ships data

These five are CI-blocker class. They are not "feature gaps" — they are exploitable defects in code paths already in production.

| ID                                                          | Package                   | Defect                                                                                                                                                                                                    | One-line fix shape                                                                                          |
| ----------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [I-063](./I-063-ghs-attribute-allowlist-never-enforced.md)  | `general-html-support`    | Attribute/class/style allowlist exported, declared in API surface, **never read at runtime**. Integrators believe they have fine-grained controls; everything that survives DOMPurify is preserved as-is. | Wire `GhsAllowRule` through the upcast pipeline or remove the API.                                          |
| [I-064](./I-064-html-embed-insert-bypasses-sanitizer.md)    | `html-embed`              | `InsertHtmlEmbedCommand` writes raw HTML to `htmlContent` without DOMPurify; `getData()` round-trips verbatim. **Stored XSS via any third-party-content workflow.**                                       | Route insert through the same sanitization the upcast path uses.                                            |
| [I-068](./I-068-html-comment-breakout-via-double-hyphen.md) | `html-comment`            | Serializer emits `` `<!--${comment}-->` `` with no escape; user-supplied `-->` closes the comment early and the suffix runs as live markup.                                                               | Escape or reject `-->` in the comment body.                                                                 |
| [I-069](./I-069-realtime-broadcasts-undo-redo.md)           | `real-time-collaboration` | Local undo/redo ops are broadcast to peers as fresh operations. Peers apply the inverse a second time. **Divergent multi-user state.**                                                                    | Filter `{ isUndoable: false }` (or the inverse marker) before submit; symmetric with the remote apply path. |
| [I-046](./I-046-ai-no-prompt-injection-pii-guards.md)       | All AI packages           | Raw document content (including selection / surrounding context) shipped to provider with no injection or PII filter. Enterprise data-leak class.                                                         | Add a redaction layer before `ai-core` HTTP path; document the boundary.                                    |

These five together represent **~600 LOC of fix surface** and dominate the practical risk in the codebase today.

## Tier 2 — architectural debt blocks future slices

Filing more features on top of these is cheaper after they land. Each issue identifies a shared abstraction that 3+ packages already silently re-derive.

### 2a. The selection-walker family

[I-017](./I-017-schema-getvalidranges-missing.md) is the parent: every attribute-toggling command in the repo reimplements range filtering. The downstream copies:

- [I-018](./I-018-getselectedblocks-duplicated.md) — 7+ block-formatting packages duplicate `getSelectedXBlocks`
- [I-023](./I-023-image-selection-walkers-duplicated.md) — 4 image satellites duplicate `findSelectedBlockImage` / `findSelectedImage`
- [I-028](./I-028-typing-trigger-textutils-duplicated.md) — 4 productivity packages duplicate `collectTextBeforePosition`

**Recommended sequencing:** I-017 first (engine API), then I-018/I-023/I-028 land as thin migrations.

### 2b. The hardcoded-upcast-list family

Several packages hardcode `['p', 'h1'..'h6']` as the upcast-block universe, so any plugin-defined block is silently invisible to them:

- [I-019](./I-019-block-formatting-hardcoded-upcast-blocks.md) — block-formatting packages (alignment, indent, line-height, style)
- [I-055](./I-055-block-toolbar-upcast-blocks-hardcoded.md) — `block-toolbar`
- [I-054](./I-054-contextual-toolbar-widget-registry-hardcoded.md) — `contextual-toolbar` widget registry

**Root cause:** `Schema` has no public "what block names allow this attribute?" query. Same shape as 2a — a missing engine introspection API.

### 2c. The URL-hardening family

`link`'s `normalizeLinkHref` is the most rigorous URL sanitizer in the repo. Other URL surfaces don't reuse it:

- [I-022](./I-022-link-security-tests-thin.md) — `link` itself is undertested for the regression surface
- [I-037](./I-037-media-embed-url-normalization-gaps.md) — `media-embed` has its own weaker sanitizer
- [I-066](./I-066-markdown-gfm-link-href-unhardened.md) — `markdown-gfm` link serialization bypasses URL hardening on egress

**Recommended fix:** extract `normalizeLinkHref` into a shared `@editor-clone/url-policy` package (or `utils/url`), wire all three callers + autolink + clipboard paste.

### 2d. The marker-overlay family

[I-074](./I-074-marker-overlay-editing-duplicated.md) flags that `comments` and `track-changes` independently reimplement marker-to-DOM overlay machinery (data boundaries, downcast wrap/unwrap, repository↔marker sync). [I-011](./I-011-conversion-selection-bridge-split.md) and [I-008](./I-008-mutation-drift-recovery.md) are adjacent — the engine's view↔model selection sync is also half-extracted.

**Recommended sequencing:** finish I-011 (extract `SelectionBridge` from `Conversion`), then collapse comments/track-changes onto it.

### 2e. The toolbar-lifecycle family

[I-048](./I-048-contextual-toolbar-lifecycle-duplicated.md) and [I-002](./I-002-ui-trio-dropdown-dialog-balloon.md) compose: there is no shared "anchored panel" UI primitive, so floating-toolbar / contextual-toolbar / block-toolbar each reinvent ~350 LOC of mount/sync/lifecycle. Adding the Dropdown / Dialog / BalloonPanel trio called for by I-002 should subsume the duplication.

## Tier 3 — test-density debt (high ROI, low risk)

Pure CI-coverage gaps. These don't change behavior; they make regressions visible. Easy wins for hardening sprints.

| ID                                                           | Package                   | Surface                                    | Current density           |
| ------------------------------------------------------------ | ------------------------- | ------------------------------------------ | ------------------------- |
| [I-010](./I-010-dataprocessor-zero-unit-tests.md)            | `engine/dataprocessor`    | HTML sanitize + parse + serialize          | 0 direct tests            |
| [I-022](./I-022-link-security-tests-thin.md)                 | `link`                    | URL allowlist + decorator attribute filter | 7 tests / 1378 LOC        |
| [I-025](./I-025-clipboard-sanitize-tests-thin.md)            | `clipboard`               | Paste sanitization boundary                | 1 negative case / 616 LOC |
| [I-031](./I-031-find-cross-block-matches-untested.md)        | `find-and-replace`        | Cross-block match correctness              | 7 tests / 1,596 LOC       |
| [I-045](./I-045-ai-chat-security-tests-thin.md)              | `ai-chat`                 | Prompt assembly + safe insert              | 7 tests / 1,364 LOC       |
| [I-052](./I-052-invisible-characters-overlay-tests-thin.md)  | `invisible-characters`    | DOM overlay positioning                    | 5 tests / 1184 LOC        |
| [I-053](./I-053-math-katex-preview-tests-thin.md)            | `math`                    | KaTeX preview + DOM insertion              | 6 tests / 1480 LOC        |
| [I-065](./I-065-source-editing-xss-tests-thin.md)            | `source-editing`          | Raw HTML apply path                        | script-only validation    |
| [I-071](./I-071-realtime-collaboration-tests-thin.md)        | `real-time-collaboration` | Engine integration bridge                  | 2 tests / 531 LOC         |
| [I-072](./I-072-comment-anchor-structural-edits-untested.md) | `comments`                | Marker anchor stability                    | 0 tests for split/join    |

**Pattern:** every package with significant security or correctness surface has roughly one negative test per ~200 LOC, where the engineering best practice for these classes is closer to one per 20 LOC (see basic-styles at 139 tests / 2722 LOC ≈ 1:20).

## Tier 4 — UX / correctness gaps (medium-impact)

Cluster by user-visible symptom:

- **Selection paths missing**: [I-050](./I-050-block-selection-no-pointer-path.md) (no pointer), [I-051](./I-051-drag-handle-mouse-only.md) (mouse-only DnD), [I-030](./I-030-mention-popup-fixed-position.md) (popup detached from caret)
- **Async / perf**: [I-036](./I-036-model-observers-unthrottled.md) (full-document recompute per keystroke in 4 packages), [I-073](./I-073-revision-history-unbounded-snapshots.md) (unbounded heap), [I-042](./I-042-uploadcare-like-missing-abort.md) (no upload abort), [I-070](./I-070-collab-pending-not-resubmitted-on-reconnect.md) (op loss on reconnect)
- **Inter-feature contracts**: [I-029](./I-029-autoformat-autotexttransform-ordering.md) (no ordering), [I-034](./I-034-pagination-ignores-page-break.md) (pagination ignores breaks)
- **Coverage gaps**: [I-032](./I-032-show-blocks-omits-table-list-labels.md), [I-024](./I-024-image-style-hard-depends-on-image-resize.md), [I-043](./I-043-asset-manager-no-upload-size-cap.md), [I-044](./I-044-import-word-unbounded-file-buffer.md)

## Tier 5 — dead code / drift

- [I-057](./I-057-vue-adapter-duplicate-orphan-modules.md) — duplicate `vue` editable + orphan composables
- [I-058](./I-058-diagnostics-dead-recorder-module.md) — unused alternate `DiagnosticsRecorder`
- [I-059](./I-059-builder-dual-resolver-export-pipelines.md) — dual resolver/export APIs on different registries
- [I-060](./I-060-builder-preview-dead-builderpreview-module.md) — dead duplicate of `index.ts`
- [I-026](./I-026-image-figure-upcast-helpers-duplicated.md) — figure upcast helpers duplicated 5×

Cosmetic but worth a sweep — these never need a spec, just a janitor commit.

## Suggested P24 slice ordering

If P24 lands as ≤8 slices, this is one viable shape:

| Slice | Name                                         | Issues covered                                                       | Why first/last                                                                       |
| ----- | -------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 24.1  | **Stop the bleeding**                        | I-063, I-064, I-068, I-069, I-046                                    | XSS + multi-user divergence — no other slice ships safely until these are closed     |
| 24.2  | **Engine introspection APIs**                | I-017, I-008, I-011, I-012                                           | Unblocks 2a, 2b, 2d; quietly halves the surface of multiple other slices             |
| 24.3  | **URL policy consolidation**                 | I-022, I-037, I-066 + clipboard paste                                | Small, well-scoped, security-credit                                                  |
| 24.4  | **UI trio (BalloonPanel, Dropdown, Dialog)** | I-002, I-048                                                         | Subsumes ~350 LOC of toolbar duplication and unblocks ai-chat / mention popup polish |
| 24.5  | **Test-density harden**                      | I-010, I-025, I-031, I-045, I-052, I-053, I-065, I-071, I-072, I-022 | Pure additive; lands as one PR per package, parallelizable                           |
| 24.6  | **Selection walker collapse**                | I-018, I-023, I-028 (depends on 24.2)                                | Refactor-only; clean after engine APIs exist                                         |
| 24.7  | **Hardcoded-block-list collapse**            | I-019, I-054, I-055 (depends on 24.2)                                | Same shape as 24.6                                                                   |
| 24.8  | **Janitor sweep**                            | I-024, I-026, I-057, I-058, I-059, I-060                             | Save the bikeshedding for the last slice                                             |

The remaining issues (Tier 4 UX/perf cluster) split naturally into per-feature follow-up slices (P25+) without blocking the above.

## Tier-correction notes for `tools/scripts/audit-feature-coverage.mjs`

Per D-003 §5 the main audit doc is auto-generated. Manually-corrected tiers from the per-package walks (see each `docs/audit/per-package/<x>.md`'s headline table) currently can't feed back without a script change. A follow-up slice should:

1. Allow each per-package doc to declare an override tier in YAML front-matter (e.g. `tier_override: 🟦`).
2. Have the script merge overrides into its output, with a `(Real)` column distinct from the `(Auto)` column.
3. Recompute the headline tier histogram with overrides applied — current tiers under-count 🟦 packages (engine, list, list-properties, link, image are all 🟦 in reality, classified 🟧 by auto).

Out of scope for P24.

## Out of scope for this synthesis

- Restating each issue's details (use [`README.md`](./README.md) for that)
- Feature-scope gaps (e.g. "navigate-to-bookmark missing") — feature scope is for `specs/`, not for the issue tracker
- Cross-referencing against any external feature catalog — clean-room boundary

## Maintenance

When new audit batches land, append new issues to [`README.md`](./README.md) and re-evaluate whether the cluster groupings here still hold. If a new family of >3 duplications appears, add a Tier 2.f entry.
