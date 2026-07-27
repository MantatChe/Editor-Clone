<!-- SPDX-License-Identifier: MIT -->

# I-072 · `@editor-clone/comments`: marker anchor stability through structural edits has zero tests

|               |                                                                      |
| ------------- | -------------------------------------------------------------------- |
| Severity      | 🟧 medium (correctness relies on engine markers; regressions silent) |
| Status        | open                                                                 |
| Discovered by | `docs/audit/per-package/collaboration.md`                            |
| Affects       | `@editor-clone/comments`, `@editor-clone/engine` (marker operations)       |
| Linked spec   | _none yet_                                                           |

## Observation

Comment threads anchor via model markers (`comment:<id>`) with `{ usingOperation: true, affectsData: true }`. `CommentsEditing` adds no custom transform logic — anchor survival through splits, merges, and deletions depends on engine marker OT (see `docs/audit/per-package/engine-model-operation.md` marker rows; hard cases noted in I-007).

The test suite (`comments.test.ts`, **4 cases**) covers:

- Creating a marker on a static range
- HTML round-trip with fixed offsets
- Sidebar UI wiring

**No test** exercises:

| Scenario                                                     | Expected behavior to assert                   |
| ------------------------------------------------------------ | --------------------------------------------- |
| Enter key inside commented range                             | marker spans correct post-split blocks        |
| Join paragraph containing comment with next paragraph        | marker range merges or splits predictably     |
| Delete text overlapping comment start/end                    | marker shrinks or is removed; repository sync |
| Remote collaborator insert inside comment (with RTC session) | marker range transforms; thread id stable     |

`CommentsRepository.syncWithMarkerNames` **deletes** repository entries when marker names disappear — a transient marker loss during bad transform would wipe thread metadata silently.

## Why it matters

Comments are advertised as durable anchors across editing. Without structural-edit tests, marker OT regressions (especially I-007 structural cells) surface only in manual multi-user QA.

## Audit-side suggestions

1. **`comments-structural.test.ts`** with table cases above using `TestEditor` + model commands (split, merge, delete).
2. **Collaboration smoke:** one RTC session, user B inserts inside user A's comment range — assert marker still resolvable and repository thread id unchanged.
3. **Document marker-authoritative sync** — if repository wipe on missing marker is intentional, note recovery path (re-import from data processor).

## Out of scope

- Custom comment-specific transform handlers (prefer engine fixes).
- Rich comment positioning (widget anchors) — not implemented.

## Promotion path

Natural add-on to the next P14 comments slice or bundled with I-007 marker×split hardening verification.
