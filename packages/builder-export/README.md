<!-- SPDX-License-Identifier: MIT -->

# @editor-clone/builder-export

Deterministic editor builder export artifacts and legacy config helpers for resolved feature selections (P23-S05).

The package exposes:

- `createBuilderExportBundle()` for deterministic `builder-config.json`, `src/custom-editor.ts`, `package.json`, and README artifacts from an accepted resolver configuration.
- `createBuilderExportSummaryMarkdown()` for release/report summaries.
- `exportBuilderConfig()`, `generateTypescriptConfig()`, `generateInstallCommand()`, and `generateCssImports()` as the existing lightweight config-export compatibility API.

Rejected resolver selections produce blocked export bundles instead of happy-path artifacts.
