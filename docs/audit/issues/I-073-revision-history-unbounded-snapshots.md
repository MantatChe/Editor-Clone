<!-- SPDX-License-Identifier: MIT -->

# I-073 · `@editor-clone/revision-history`: in-memory revision store has no retention cap or GC

|               |                                                    |
| ------------- | -------------------------------------------------- |
| Severity      | 🟧 medium (memory growth in long editing sessions) |
| Status        | open                                               |
| Discovered by | `docs/audit/per-package/collaboration.md`          |
| Affects       | `@editor-clone/revision-history`                      |
| Linked spec   | _none yet_                                         |

## Observation

`RevisionHistoryRepository` (`revisionhistoryrepository.ts`) stores revisions in a private `_revisions: Map<string, Revision>`. Each revision holds a full `data: string` snapshot from `editor.getData()`.

`RevisionHistoryEditing` auto-save (`revisionhistoryediting.ts:130-161`) creates a new automatic revision when:

- Model change count crosses `changesThreshold` (default 5), or
- `intervalMs` elapses (if configured),

skipping only when HTML equals `latestRevision.data`.

There is **no**:

- `maxRevisions` or `maxAutomaticRevisions` config
- Byte budget or approximate size accounting
- Prune/GC of old automatic snapshots
- Persistence offload (all in-memory)

Automatic revision counter increments unboundedly (`_automaticRevisionCount`).

## Why it matters

Long-lived sessions with auto-save enabled accumulate full HTML copies — O(n²) memory if document grows over time. Integrators embedding revision history in browser tabs may hit heap limits without obvious UI signal. Diff (`revisionutils.ts`) also allocates LCS tables up to 600k cells — large snapshots amplify cost at compare time.

## Audit-side suggestions

1. **Config knobs:** `maxAutomaticRevisions`, optional `maxTotalRevisions`, `pruneStrategy: 'oldest-automatic' | 'oldest'`.
2. **`pruneRevisions()`** on repository — keep manual revisions, trim automatic beyond cap.
3. **Test:** auto-save 20 times → assert Map size ≤ cap.
4. **Document** that revisions are session-local unless integrator persists via `onChange`.

## Out of scope

- Server-side revision storage / cloud sync.
- Semantic model-level diffs (current token-LCS on HTML is intentional v1).

## Promotion path

Self-contained hardening slice; no OT dependency.
