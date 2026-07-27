<!-- SPDX-License-Identifier: MIT -->

# I-059 · Builder stack: dual resolver/analysis/export APIs on different manifest registries

|               |                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| Severity      | 🟧 medium (both paths work; integrator confusion + config drift)                                                   |
| Status        | open                                                                                                               |
| Discovered by | `docs/audit/per-package/builder.md`                                                                                |
| Affects       | `@editor-clone/builder-resolver`, `@editor-clone/builder-analysis`, `@editor-clone/builder-export`, `@editor-clone/builder-ui` |
| Linked spec   | _none yet_                                                                                                         |

## Observation

The builder packages expose **two parallel pipelines** keyed to different manifest registries:

| Stage    | Compact / legacy API     | Registry                           | Full / shell API              | Registry                    |
| -------- | ------------------------ | ---------------------------------- | ----------------------------- | --------------------------- |
| Resolve  | `resolveBuilderConfig`   | `DEFAULT_BUILDER_FEATURE_REGISTRY` | `resolveEditorBuild`          | `FEATURE_MANIFEST_REGISTRY` |
| Analyze  | `analyzeBuilderConfig`   | compact resolution                 | `createBuilderAnalysisReport` | full resolution             |
| Export   | `exportBuilderConfig`    | compact config                     | `createBuilderExportBundle`   | full config                 |
| UI entry | `createBuilderViewModel` | compact                            | `renderEditorBuilderShell`    | full                        |

Output shapes differ materially:

- Compact `EditorBuildConfig`: `pluginImports[]`, `packages[]`, flat `defaultConfig`.
- Full config: `packageImports[]` with export paths, `pluginConstructors`, `bundleSize` aggregate, `licenseMetadata`, conflict choice objects.

Both live in the same source files (`resolver.ts`, `index.ts` for analysis/export). Tests split across `resolver.test.ts` vs `builderresolver.test.ts` without asserting cross-pipeline equivalence for shared feature IDs.

## Why it matters

An integrator using `createBuilderViewModel` + `exportBuilderConfig` gets a **different artifact** than the editor-builder shell using `renderEditorBuilderShell` + `createBuilderExportBundle`, even for identical checkbox selections (when feature exists in both registries). Preview session uses compact resolver while sandbox uses full resolver — mixed pipeline in one app.

## Audit-side suggestions

1. Deprecate compact APIs or make them thin wrappers over `resolveEditorBuild`.
2. Single `EditorBuildConfig` type exported from resolver; analysis/export accept only that.
3. Add equivalence tests: sample feature IDs resolve to same plugin set on both paths (or document intentional differences).
4. Point `builderui.ts` view-model at full registry or mark deprecated in README.

## Out of scope

- Real bundler-based size analysis.
- Generating zip archives.

## Promotion path

Architectural consolidation slice before P24 builder UX expansion — medium effort, high clarity payoff.
