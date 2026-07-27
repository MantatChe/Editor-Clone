<!-- SPDX-License-Identifier: MIT -->

# I-071 · `@editor-clone/real-time-collaboration`: integration layer under-tested (2 tests / 531 LOC)

|               |                                                                      |
| ------------- | -------------------------------------------------------------------- |
| Severity      | 🟧 medium (no known regression yet, but collaboration glue untested) |
| Status        | open                                                                 |
| Discovered by | `docs/audit/per-package/collaboration.md`                            |
| Affects       | `@editor-clone/real-time-collaboration`                                 |
| Linked spec   | _none yet_                                                           |

## Observation

`packages/real-time-collaboration/` ships **531 LOC** across 6 source files and **2 unit tests** (`realtimecollaboration.test.ts`). The tests cover:

1. Two-document insert convergence through a fake multiplex hub (latency p95 smoke).
2. Awareness selection publish + remote cursor label rendering.

Untested paths include:

| Path                                                                   | Risk                              |
| ---------------------------------------------------------------------- | --------------------------------- |
| `_transformRemoteForOptimisticLocalState` with multiple pending locals | OT ordering bugs                  |
| Remote apply while local suggestion/comment markers exist              | marker divergence                 |
| Session destroy / disconnect cleanup                                   | listener leaks                    |
| `submitLocalOperations: false` option                                  | integrator mode                   |
| Concurrent structural edits (split + type)                             | relies on engine + session wiring |
| Reconnect mid-edit                                                     | pairs with I-070                  |

Compare `collaboration-core` (24 tests / 2,403 LOC ≈ 1:100) and `track-changes` (7 tests / 1,638 LOC).

## Why it matters

This package is the **only** place engine documents meet the wire protocol. Regressions in `_submitChange` / `_applyRemoteOperation` (including I-069) would not surface in CI beyond two happy-path scenarios.

## Audit-side suggestions

1. **Table-driven session tests** using the existing `LocalCollaborationHub` fake — no browser required.
2. **Optimistic transform test:** local pending + remote insert at same position → assert transformed op applied once.
3. **Marker preservation test:** comment or suggestion marker present, remote text insert inside range — assert marker range updated.
4. **Undo policy test** (after I-069 fix): undo does not increase server op count.

## Out of scope

- Full Playwright multi-browser suite — optional later.
- OT matrix cell coverage — I-007.

## Promotion path

Test-debt slice alongside I-069 fix; can land in one PR with hub-based fakes.
