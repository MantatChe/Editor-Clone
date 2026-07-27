<!-- SPDX-License-Identifier: MIT -->

# I-056 · `@editor-clone/builder-preview`: `BuilderPreviewSession` ignores resolved plugin set

|               |                                                                  |
| ------------- | ---------------------------------------------------------------- |
| Severity      | 🟧 medium (resolution metadata only; preview content misleading) |
| Status        | open                                                             |
| Discovered by | `docs/audit/per-package/builder.md`                              |
| Affects       | `@editor-clone/builder-preview`                                     |
| Linked spec   | _none yet_                                                       |

## Observation

`packages/builder-preview/src/index.ts` exports `BuilderPreviewSession.rebuild()` which:

1. Calls `resolveBuilderConfig(selected, { preset })` and stores the full `BuilderResolution` on state.
2. On `resolution.ok`, creates **`HeadlessEditor.create(nextData)`** with the **default headless plugin bundle** — it never reads `resolution.config.pluginImports`, `pluginConstructors`, or toolbar items.

The same package also ships `createBuilderPreviewSandbox()` + `createClassicEditorPreviewAdapter()`, which **do** mount editors from resolved config. The session API is documented as a "compatibility surface" but tests only assert `resolution.ok` and HTML preservation, not feature fidelity.

Additional behavior: `loadHeadlessEditor()` returns `null` when `typeof window !== 'undefined'`, so **no editor instance exists in browser environments** — the session stores resolution + HTML string only.

## Why it matters

Users (and tests) can select features like `bold`, `italic`, `link` and see `resolution.ok === true` while the preview editor lacks those plugins. Export/analysis paths produce correct configs, but the session preview **silently misrepresents** the selected build. This undermines the builder's core value proposition for integrators using the simpler session API.

## Audit-side suggestions

1. Deprecate `BuilderPreviewSession` in favor of sandbox + adapter, or wire session rebuild through the same adapter interface.
2. If session must remain, pass resolved plugins into `HeadlessEditor.create` (or delegate to classic adapter).
3. Add a test: select `bold`-only vs default, assert preview HTML differs after executing bold (would fail today).
4. Document browser null-editor behavior explicitly in README.

## Out of scope

- Expanding `CLASSIC_EDITOR_PLUGINS` coverage in classic adapter (separate preview-depth concern).
- Zip/tarball export of preview bundles.

## Promotion path

Fix session to delegate to `BuilderPreviewAdapter`, or remove session from public API if sandbox is canonical. Natural home: next builder-preview hardening slice.
