<!-- SPDX-License-Identifier: MIT -->

# Phase 22 / Slice 01 — Phase-Level Browser Smoke Expansion

P22-S01 turns post-P0 feature validation into a phase-level browser gate. Each implemented phase from P12 through P21 owns a `pN-smoke.spec.ts` file with realistic user/API flows that exercise the feature surface without depending on manual exploratory clicking.

## Acceptance Contract

- `apps/e2e/tests/p12-smoke.spec.ts` through `p21-smoke.spec.ts` exist.
- Each smoke file carries 5-15 flows or assertions for the phase's shipped feature set.
- `pnpm test:smoke` discovers the smoke files via `p*-smoke.spec.ts`.
- `pnpm test:browser` discovers smoke specs dynamically, so later phases cannot be forgotten by the runner.
- Smoke tests may be focused subsets, but they must not replace or weaken the broader `pN-features.spec.ts` matrices.

## Invariants

- Browser smoke failures must be fixed in product code or test infrastructure; do not remove the failing scenario to make the gate green.
- Every flow that mutates editor data must assert parseable serialized HTML.
- Node-only runtime phases, such as adapters, still run through Playwright's gate when their surface is not a toolbar button.
