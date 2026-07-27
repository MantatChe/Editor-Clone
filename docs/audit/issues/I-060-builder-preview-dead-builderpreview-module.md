<!-- SPDX-License-Identifier: MIT -->

# I-060 · `@editor-clone/builder-preview`: dead duplicate `builderpreview.ts` mirrors `index.ts`

|               |                                       |
| ------------- | ------------------------------------- |
| Severity      | 🟩 low (dead code; no runtime impact) |
| Status        | open                                  |
| Discovered by | `docs/audit/per-package/builder.md`   |
| Affects       | `@editor-clone/builder-preview`          |
| Linked spec   | _none yet_                            |

## Observation

`packages/builder-preview/src/builderpreview.ts` (~94 LOC) is a near-exact duplicate of the `BuilderPreviewSession` / `createBuilderPreview` implementation in `src/index.ts`. Nothing imports `builderpreview.ts` — it is not re-exported from `index.ts` or referenced in tests.

The canonical session API lives in `index.ts` alongside sandbox exports.

## Why it matters

Duplicate modules invite divergent bug fixes (already related to **I-056** session behavior). Dead code increases review surface and confuses API extractor / contributor navigation.

## Audit-side suggestions

1. Delete `builderpreview.ts`.
2. If history requires a separate module, re-export from index only — single source of truth.

## Out of scope

- Session plugin wiring (see I-056).

## Promotion path

Trivial deletion PR bundled with I-056 preview work.
