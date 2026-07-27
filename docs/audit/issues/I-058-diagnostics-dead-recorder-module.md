<!-- SPDX-License-Identifier: MIT -->

# I-058 · `@editor-clone/diagnostics`: unused alternate `DiagnosticsRecorder` in `diagnosticsrecorder.ts`

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| Severity      | 🟧 medium (no runtime bug; dead code + schema drift) |
| Status        | open                                                 |
| Discovered by | `docs/audit/per-package/a11y-and-adapters.md`        |
| Affects       | `@editor-clone/diagnostics`                             |
| Linked spec   | _none yet_                                           |

## Observation

`packages/diagnostics/src/diagnostics.ts` defines and exports the active `DiagnosticsRecorder` class used by the `Diagnostics` plugin. It produces reports with:

- `format: 'editor-clone-diagnostics-report'`
- `formatVersion: 1`
- `recentEntries[]` with command/model-change/error types

`packages/diagnostics/src/diagnosticsrecorder.ts` defines a **second class also named `DiagnosticsRecorder`** with a different API:

- Uses `@editor-clone/core` sanitizers (`sanitizeDiagnosticOperation`, `serializeDiagnosticError`)
- Produces reports with `schemaVersion: 1`, `reportId`, `recentOperations`, async command tracking via `runCommand`
- Never imported — repository-wide grep finds **zero references** to this file

`src/index.ts` exports only from `diagnostics.js`.

## Why it matters

Future contributors may wire the wrong recorder or extend the dead module assuming it is canonical. The two report shapes are incompatible; merging them later is harder than deleting or integrating now. Tests cover only the active path — the dead module has **zero test coverage**.

## Audit-side suggestions

1. Delete `diagnosticsrecorder.ts` if superseded, **or** migrate plugin to core-sanitized report shape and delete inline recorder.
2. If both shapes are needed, rename one class and document which is public.
3. Add a lint/rule or package export audit preventing duplicate default-export class names across files.

## Out of scope

- Visual model inspector UI.
- Conversion/view logging.

## Promotion path

Single-file deletion or merge — ideal cleanup PR with no spec dependency.
