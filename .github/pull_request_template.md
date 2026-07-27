<!-- SPDX-License-Identifier: MIT -->

## Summary

<!-- 1-3 sentences on what this PR does -->

## Slice / Spec reference

- Slice ID: P{phase}-S{slice}
- Spec file: `specs/phase-{N}/{slice}.md`

---

## Compliance Checklist (required; see `docs/legal/LICENSE-POLICY.md`)

- [ ] I have NOT read any code from `@reference-editor/*` or any GPL/AGPL/LGPL/SSPL/BUSL/MPL/EUPL-licensed project while writing this PR.
- [ ] I have NOT pasted any such code into an AI assistant.
- [ ] Any new dependencies are listed in `docs/legal/LICENSE-POLICY.md` Section 4 (ALLOWED-DEPENDENCIES) AND in `docs/legal/ALLOWED-DEPENDENCIES.yaml`.
- [ ] `pnpm ci:licenses` passes locally.
- [ ] `pnpm ci:similarity-check` passes on the compliance runner; local corpus-missing skips are not release evidence.
- [ ] All new files include `// SPDX-License-Identifier: MIT` (or equivalent for non-TS files) at the top.

## Full Gate Checklist (see `docs/prompts/PROMPT-MANUAL.md` §4)

- [ ] Gate 1 — `pnpm ci:licenses` PASS
- [ ] Gate 2 — `pnpm ci:similarity-check` PASS (tier A 15% / tier B 8%)
- [ ] TypeScript — `pnpm typecheck` PASS
- [ ] Unit suite — `pnpm test` PASS
- [ ] Gate 3 — `pnpm test:schema-regression` PASS
- [ ] Gate 4 — `pnpm test:fixtures` PASS
- [ ] Gate 5 — `pnpm test:regression` PASS (happy-dom regression suite)
- [ ] Build — `pnpm build` PASS
- [ ] Gate 7c — `pnpm test:p22-monkey` PASS (CI; full local bundle: `pnpm test:p22`; browser-only: `pnpm test:virtual-user`)
- [ ] Gate 7 — `pnpm test:browser` PASS (Chromium smoke; multi-browser/mobile matrix is separate from this gate)
- [ ] Gate 6 — `pnpm test:ime` PASS (or marked N/A with justification for no input/view/typing changes)
- [ ] Public API surface lock — `pnpm ci:api-extractor` PASS (Changesets entry committed for intentional changes)

---

## §4A Self-Review Pass (writer's first pass; see PROMPT-MANUAL.md §4A)

### Bloat check

<!-- bullets, or "no bloat found" -->

### Restructure check

<!-- bullets with size impact -->

### Speed check

<!-- bullets with complexity notes -->

### Allocation check

<!-- bullets, or "no excess allocations identified" -->

### Re-run after §4A self-review (FULL gate set; paste tails)

<details><summary>Click to expand</summary>

```
pnpm typecheck       → ...
pnpm test            → ...
pnpm test:fixtures   → ...
pnpm test:schema-regression → ...
pnpm test:regression → ...
pnpm test:ime        → ...
pnpm build           → ...
pnpm ci:licenses     → ...
pnpm ci:similarity-check → ...
pnpm ci:api-extractor → ...
pnpm test:p22-monkey   → ...   # Gate 7c (CI default)
pnpm test:virtual-user → ...   # browser virtual-user + selection-regression only
pnpm test:p22          → ...   # full local/release bundle (perf + visual + monkey)
pnpm test:browser    → ...
```

</details>

- Net LOC delta after §4A: +/- N
- Perf delta (if applicable): ...

---

## §4B Adversarial Reviewer Pass (FRESH context; see PROMPT-MANUAL.md §4B)

- [ ] Reviewer spawned in a brand-new AI session (Task tool subagent / new chat / fresh API call).
- [ ] Reviewer used the canonical prompt from `PROMPT-MANUAL.md` §4B.4 verbatim.
- [ ] Reviewer report committed at `docs/prompts/reviews/P{phase}-S{slice}-r1.md`.

- Reviewer model: <name>
- Verdict: BLOCKED | APPROVED-WITH-FINDINGS | APPROVED-CLEAN
- Findings addressed:
  - F1 — <one-line>: <fixed / dismissed with justification>
  - F2 — ...

### Re-run after §4B fixes (FULL gate set; paste tails)

<details><summary>Click to expand</summary>

```
pnpm typecheck       → ...
pnpm test            → ...
pnpm test:fixtures   → ...
pnpm test:schema-regression → ...
pnpm test:regression → ...
pnpm test:ime        → ...
pnpm build           → ...
pnpm ci:licenses     → ...
pnpm ci:similarity-check → ...
pnpm ci:api-extractor → ...
pnpm test:p22-monkey   → ...   # Gate 7c (CI default)
pnpm test:virtual-user → ...   # browser virtual-user + selection-regression only
pnpm test:p22          → ...   # full local/release bundle (perf + visual + monkey)
pnpm test:browser    → ...
```

</details>

- Net LOC delta after §4B fixes: +/- N (vs. post-§4A)
- Cumulative LOC delta on this PR: +/- N (vs. base branch)
