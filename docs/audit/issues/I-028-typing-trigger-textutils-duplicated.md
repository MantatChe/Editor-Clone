<!-- SPDX-License-Identifier: MIT -->

# I-028 · Productivity typing triggers duplicate `collectTextBeforePosition` / code-context helpers

|               |                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (maintainability; bug fixes must be replicated 4×)                                        |
| Status        | open                                                                                                |
| Discovered by | `docs/audit/per-package/productivity.md`                                                            |
| Affects       | `@editor-clone/autoformat`, `@editor-clone/auto-text-transform`, `@editor-clone/mention`, `@editor-clone/emoji` |
| Linked spec   | _none yet_                                                                                          |

## Observation

Four productivity packages each ship their own "text before the collapsed caret" collector:

| Package               | File           | LOC | Variant                                            |
| --------------------- | -------------- | --: | -------------------------------------------------- |
| `autoformat`          | `textutils.ts` |  47 | Plain string; includes `selectionIsInCodeContext`  |
| `mention`             | `textutils.ts` |  18 | Identical string collector                         |
| `emoji`               | `textutils.ts` |  18 | Identical string collector                         |
| `auto-text-transform` | `modeltext.ts` |  78 | Extended: `modelOffsets[]`, attribute preservation |

`mention/src/textutils.ts` and `emoji/src/textutils.ts` are **byte-for-byte identical**. `autoformat/src/textutils.ts` adds `selectionIsInCodeContext`, which is duplicated again in `auto-text-transform/src/modeltext.ts` (same block-walk + inline `code` attribute check, different `codeBlock` import style).

`@editor-clone/link` exports a related `collectTextBeforePosition` for autolink — fifth copy in the repo, outside this batch but same shape.

## Why it matters

Any fix to inline-object boundary behavior (e.g. mention chip between trigger text and caret) must be applied separately in four packages. `auto-text-transform` already solved the hard case (`modelOffsets` mapping, reset on non-text children) but that logic is not shared — `autoformat`, `mention`, and `emoji` still use the naive string concatenation that breaks when inline objects sit in the parent.

This is the same class of debt as I-018 (`getSelectedBlocks` duplication in block-formatting): small helpers copied per feature instead of one engine/utils export.

## Audit-side suggestions

1. Extract `collectTextBeforePosition` + `selectionIsInCodeContext` to `@editor-clone/typing` or `@editor-clone/utils` with the **extended** `modelOffsets` variant as the default API.
2. Migrate `autoformat`, `mention`, and `emoji` to the shared helper; delete the three duplicate files.
3. Add one cross-package test in `typing` proving inline-object boundaries behave consistently.

## Out of scope

- Wiring `@editor-clone/link` autolink into `autoformat` (separate feature).
- Building a unified transformer registry (see I-029).

## Promotion path

Low-risk refactor PR: extract helper, swap imports, delete duplicates. No behavior change if tests pass. Natural companion to I-029.
