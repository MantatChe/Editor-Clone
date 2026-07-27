<!-- SPDX-License-Identifier: MIT -->

# Builder — 6 packages

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of `@editor-clone/builder-manifest`, `@editor-clone/builder-resolver`, `@editor-clone/builder-analysis`, `@editor-clone/builder-export`, `@editor-clone/builder-preview`, and `@editor-clone/builder-ui`.

## Headline

| Package            |  Files |        LOC |  Tests | Auto | Real                                                                   |
| ------------------ | -----: | ---------: | -----: | ---- | ---------------------------------------------------------------------- |
| `builder-manifest` |     10 |      6,342 |      7 | 🟦   | **🟦** (109-entry generated registry + hand defaults)                  |
| `builder-resolver` |      5 |        735 |      9 | 🟦   | **🟧** ↑ (dependency/conflict resolution works; **dual API surfaces**) |
| `builder-analysis` |      5 |        712 |      5 | 🟦   | **🟧** ↑ (manifest-sum sizing; no real bundler simulation)             |
| `builder-export`   |      5 |        600 |      5 | 🟦   | **🟧** ↑ (multi-artifact export; **dual export paths**)                |
| `builder-preview`  |      9 |      1,091 |      7 | 🟦   | **🟧** ↑ (sandbox+adapter solid; session API ignores plugins)          |
| `builder-ui`       |      8 |      1,492 |     10 | 🟦   | **🟧** ↑ (full DOM shell; coexists with simpler view-model API)        |
| **TOTAL**          | **42** | **10,972** | **43** |      |                                                                        |

The builder stack implements a clean-room "choose features → resolve → analyze → preview → export → UI" pipeline. Manifest data dominates LOC (generated registry ~4.3k lines). Pipeline stages are **mostly decoupled** via typed interfaces, but **two parallel resolver/export/analysis APIs** create integration drift between the legacy compact path and the full editor-builder shell path.

## Per-package deep dive

### `builder-manifest` (6,342 LOC, 7 tests, 🟦)

**Dual registry systems:**

1. **`DEFAULT_BUILDER_FEATURES` + `createFeatureRegistry()`** (`defaultfeatures.ts`, `registry.ts`) — compact `BuilderFeatureManifest` records: `id`, `displayName`, `category`, `packageName`, `importName`, `dependencies`, `conflicts`, `toolbarItems`, `estimatedSizeKb`, `testTags`, `flags`, etc. Used by `resolveBuilderConfig`.

2. **`FEATURE_MANIFEST_REGISTRY`** (`generated/registry.ts`) — **109 feature entries** with rich metadata: `packageImport` (paths, plugin/editor/adapter exports), `bundleSize` (bytes + confidence), `license` (packageJsonPath, policyPath), `documentation` (specPaths), structured `conflicts` with resolution hints. Generated from package `builder-manifest.ts` files across the monorepo.

**Supporting modules:**

- `types.ts` — category unions, manifest shapes, encoded builder state.
- `define.ts` — `defineFeatureManifest`, `defineFeatureManifestRegistry` type helpers.
- `validate.ts` — manifest validation helpers.
- `presets.ts` — preset bundles (classic, minimal, etc.).
- `encodeBuilderState` / `decodeBuilderState` — URL-shareable selection JSON.

**Format:** TypeScript manifests compiled to JSON-shaped runtime objects; not a standalone JSON schema file, but serializable.

**Tests:** registry dedup, encode/decode state, generated registry category counts, validation rejects bad entries.

**Verdict:** The manifest layer is the **deepest package in this audit batch** — real feature→package mapping at scale.

### `builder-resolver` (735 LOC, 9 tests, 🟧)

**Two resolver APIs in one package (`resolver.ts`):**

| API                    | Input registry                     | Output shape                                                                                               | Used by                                                         |
| ---------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `resolveBuilderConfig` | `DEFAULT_BUILDER_FEATURE_REGISTRY` | `BuilderResolution` + compact `EditorBuildConfig`                                                          | `builderui.ts`, `BuilderPreviewSession`, legacy analysis/export |
| `resolveEditorBuild`   | `FEATURE_MANIFEST_REGISTRY`        | `EditorBuildResolution` + rich config (packageImports, bundleSize sum, license metadata, conflict choices) | `builder-ui/model.ts`, sandbox preview, full export bundle      |

**Shared behavior:**

- Transitive dependency auto-select with trace logging.
- Preset expansion (preset ID → feature list).
- Conflict detection (`collectConflicts` / `collectLegacyConflicts`).
- Unknown feature diagnostics.

**Legacy-only extras:** `FeatureConflictPreference` (keep/remove one side), `excludedFeatureIds`, duplicate-selection errors, ordered feature ranking (utils→engine→core→ui→paragraph).

**Conflict detection:** ✅ Both paths. **Force mode:** `resolveBuilderConfig({ force: true })` can mark `ok: true` despite conflicts.

**Tests:** split across `resolver.test.ts` (legacy) and `builderresolver.test.ts` (compact).

**Gap:** Integrators hitting `createBuilderViewModel` get a different config shape than `renderEditorBuilderShell`. Filing **I-059**.

### `builder-analysis` (712 LOC, 5 tests, 🟧)

**Two analysis tiers:**

1. **Legacy compact (`builderanalysis.ts`):** `analyzeBuilderConfig` → `featureCount`, `estimatedSizeKb` (sum of manifest estimates), `categoryCounts`, `licenseSummary`, `testTags`, `warnings`, `conflictCount`, browser support notes.

2. **Full report (`index.ts`):** `createBuilderAnalysisReport` → schema-versioned report with `contentHash`, per-feature bundle items, dependency edges, license groups, testing tag breakdown, declared vs unresolved conflicts, unsupported-browser warnings for target matrix (`chromium`, `firefox`, `webkit`). Markdown summary export.

**Tree-shaking / bundler simulation:** ❌ Sizes are **manifest-declared estimates** (`feature-manifest-sum` or `source-ts-bytes`); no esbuild/rollup pass. Warnings explicitly say low-confidence estimates are directional.

**Tests:** both tiers; blocked resolution still produces partial analysis in full path.

### `builder-export` (600 LOC, 5 tests, 🟧)

**Two export paths:**

1. **`exportBuilderConfig`** (`builderexport.ts` / re-export in `index.ts`) — compact output: TypeScript config snippet, JSON, `pnpm add …` install command, CSS import lines, share-state encoding. Uses compact `EditorBuildConfig`.

2. **`createBuilderExportBundle`** (`index.ts`) — when `resolution.ok`, emits **4 artifacts**: `builder-config.json`, `src/custom-editor.ts` (ClassicEditor factory with plugin imports), `package.json`, `README.md`. Content hashes per artifact. Blocked resolver → empty artifacts + `blockedReason`.

**Runnable bundle:** ✅ Full path generates installable workspace package skeleton (not zip/tarball, but complete file set). Compact path emits copy-paste snippets only.

**Tests:** both paths; conflict-blocked export returns `ok: false`.

### `builder-preview` (1,091 LOC, 7 tests, 🟧)

**Three surfaces:**

1. **`createBuilderPreviewSandbox()`** (`sandbox.ts`) — **correct pipeline integration:**
   - Takes `BuilderPreviewAdapter` + `resolveEditorBuild` resolution.
   - Sample documents with feature-compatibility metadata.
   - Preserves user HTML when feature set still supports sample schema.
   - Isolates adapter failures without crashing shell.
   - DOM panel with styles, status, warnings.

2. **`createClassicEditorPreviewAdapter()`** (`classic-adapter.ts`) — maps resolved `pluginConstructors` to `ClassicEditor` plugins from `CLASSIC_EDITOR_PLUGINS`; installs toolbar items via `componentFactory`; `analyze()` reports unsupported features.

3. **`BuilderPreviewSession` / `createBuilderPreview()`** (`index.ts`, duplicate in unused `builderpreview.ts`):
   - Calls `resolveBuilderConfig` for metadata.
   - On success, creates **`HeadlessEditor.create(nextData)` with default plugin set** — **does not pass resolved plugins**.
   - In browser (`typeof window !== 'undefined'`), `loadHeadlessEditor()` returns `null` — no editor at all in DOM environments.
   - Tests only assert resolution ok + data preservation, not plugin fidelity.

**Used by:** `apps/editor-builder` live preview uses sandbox + classic adapter (good path). Session API is compatibility shim with misleading behavior. Filing **I-056**; dead `builderpreview.ts` duplicate noted in **I-060**.

### `builder-ui` (1,492 LOC, 10 tests, 🟧)

**Two UI APIs:**

1. **View-model helpers (`builderui.ts`):** `createBuilderViewModel`, `toggleFeature`, `selectPreset`, `renderBuilderSummary`, `renderFeatureTreeHtml` — string/HTML oriented; uses compact resolver + legacy analysis type alias.

2. **Full DOM shell (`render.ts` + `model.ts`):** `renderEditorBuilderShell(container)` — vanilla DOM (no React/Vue); preset rail, searchable feature tree, resolver diagnostics sidebar, analysis panel, export artifacts panel, decision trace. **`model.ts`** drives selection state via `resolveEditorBuild` on `FEATURE_MANIFEST_REGISTRY`.

**Pipeline coupling:**

```
manifest (FEATURE_MANIFEST_REGISTRY)
    → resolveEditorBuild (model.ts, sandbox)
    → createBuilderAnalysisReport (render sidebar)
    → createBuilderExportBundle (render export panel)
    → adapter preview (external: editor-builder app)
```

**UI bypass risk:** `createBuilderViewModel` **does bypass** the full registry — uses compact features only. The shell path is the authoritative integrator experience.

**Tests:** shell snapshot, search filters, resolver-driven disable reasons, conflict UI, render smoke. `builderui.test.ts` covers view-model separately.

**Standalone:** Vanilla TS DOM — embeddable in any host; styles injected once via `BUILDER_UI_STYLES`.

## Real gaps

### Pipeline / architecture

1. **Dual resolver + export + analysis APIs** — compact vs full registry shapes diverge; same feature ID can resolve differently depending on entrypoint (**I-059**).
2. **`BuilderPreviewSession` ignores resolved plugin list** — resolution is bookkeeping only; preview content uses default headless editor (**I-056**).
3. **Dead duplicate `builderpreview.ts`** — copy of session logic in `index.ts`, not imported (**I-060**).
4. **No tarball/zip export** — artifacts are in-memory strings; host must persist.
5. **Bundle size is estimated** — no webpack/vite bundle analysis job.

### `builder-manifest`

1. Two category enum variants (`HTML & Markdown` vs `HTML/Markdown` in generated categories list) — minor inconsistency.
2. Generated registry is huge — validation tests exist but full registry integrity is mostly generator-trusted.

### `builder-preview`

1. Browser session API creates no editor (`loadHeadlessEditor` returns null in window).
2. Classic adapter only knows `CLASSIC_EDITOR_PLUGINS` map — features outside that set get warnings but export still succeeds.

### `builder-ui`

1. No live preview panel inside shell — preview delegated to consuming app (`editor-builder`).
2. `renderFeatureTreeHtml` (builderui) vs `renderEditorBuilderShell` (render) — two HTML renderers.

## Sub-feature checklist

| Sub-feature                           | Package          | Status | Notes                                           |
| ------------------------------------- | ---------------- | ------ | ----------------------------------------------- |
| Feature manifest registry             | builder-manifest | ✅     | 109 generated + hand defaults                   |
| Presets / encoded share state         | builder-manifest | ✅     | URL-safe JSON                                   |
| Dependency auto-resolution            | builder-resolver | ✅     | Both APIs                                       |
| Conflict detection                    | builder-resolver | ✅     | With optional preference resolution (legacy)    |
| Bundle size analysis                  | builder-analysis | ⚠️     | Manifest-sum estimates only                     |
| License / test-tag aggregation        | builder-analysis | ✅     | Full report path                                |
| TypeScript + JSON export snippets     | builder-export   | ✅     | Compact path                                    |
| Multi-file custom editor bundle       | builder-export   | ✅     | Full path (4 artifacts)                         |
| Resolver-aware sandbox preview        | builder-preview  | ✅     | `createBuilderPreviewSandbox` + classic adapter |
| Session preview with selected plugins | builder-preview  | ❌     | Default HeadlessEditor only                     |
| Vanilla DOM builder shell             | builder-ui       | ✅     | Search, presets, export sidebar                 |
| View-model API (compact)              | builder-ui       | ✅     | Separate from shell                             |
| End-to-end preview inside UI package  | builder-ui       | ❌     | External app wires preview                      |

## Verdict

- **`builder-manifest`:** **🟦** — Substantive generated registry; foundation is solid.
- **`builder-resolver`:** **🟧** — Resolution logic works; dual APIs need consolidation (**I-059**).
- **`builder-analysis`:** **🟧** — Useful directional metrics; not a real bundle analyzer.
- **`builder-export`:** **🟧** — Full artifact bundle is real; dual paths mirror resolver split.
- **`builder-preview`:** **🟧** — Sandbox + classic adapter are production-grade; session API is a stub (**I-056**, **I-060**).
- **`builder-ui`:** **🟧** — Rich shell when using `renderEditorBuilderShell`; compact view-model is a lighter alternate entry.

**Issues filed: I-056 (preview session ignores plugins), I-059 (dual pipeline APIs), I-060 (dead builderpreview.ts duplicate).**
