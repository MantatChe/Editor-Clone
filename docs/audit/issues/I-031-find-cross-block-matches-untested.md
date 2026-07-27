<!-- SPDX-License-Identifier: MIT -->

# I-031 · `@editor-clone/find-and-replace`: flat root text index allows cross-block matches; 7 tests / 1,596 LOC

|               |                                                            |
| ------------- | ---------------------------------------------------------- |
| Severity      | 🟧 medium (incorrect match semantics + thin test coverage) |
| Status        | open                                                       |
| Discovered by | `docs/audit/per-package/productivity.md`                   |
| Affects       | `@editor-clone/find-and-replace`                              |
| Linked spec   | _none yet_                                                 |

## Observation

`findTextMatches` (`findutils.ts:49-84`) walks the entire `main` root with `singleCharacters: true`, appends every text node's characters into one string, and runs `RegExp.matchAll` on the concatenated buffer. **No block boundary sentinel** is inserted between block elements.

Because the walker visits text in document order, the last character of block _N_ is adjacent in the index to the first character of block _N+1_. A query whose characters happen to span that junction can produce a `FindMatch` range that crosses block boundaries — almost certainly not what users expect from "find in document."

The package ships **1,596 src LOC** and **7 unit tests**. Tests cover case-insensitivity, whole-word, regex, marker serialization, replace, replaceAll, and active selection — but **never two adjacent paragraphs** where a query would falsely span them.

`buildSearchPattern` branches (invalid regex, escapeRegex, empty query, flag combinations) have only one dedicated test (`returns null for invalid regex`).

## Why it matters

Find-and-replace is user-facing correctness code. Cross-block false positives erode trust; missing table-driven tests for `buildSearchPattern` and per-block scanning make regressions silent during refactors (same class of debt as I-022 for link URL normalization).

## Audit-side suggestions

1. **Fix semantics:** scan per text block (or insert `\u0000` block separators and reject matches crossing them). Align replace/replaceAll with the same boundary rules.
2. **Add `findutils.test.ts`** table-driving: empty query, escaped metacharacters, `matchCase` toggle, whole-word at block edges, cross-paragraph negative case.
3. **Add integration test:** `<p>hel</p><p>lo</p>` + query `hello` → expect 0 matches (after fix) or document intentional behavior.

## Out of scope

- Multi-root editor search (only `main` today — acceptable until multi-root lands).
- Migrating find UI to `DialogView` (I-002).

## Promotion path

Fix + tests in one PR. Behavior change may be breaking for anyone relying on cross-block matches (unlikely intentional). Document in CHANGELOG.
