# ENGINE-DEBT — Gate 2 similarity scanner `skipped` on CI

Date: 2026-06-12
Status: **RESOLVED** (2026-06-14) — compliance runner + corpus provisioned; Gate 2 passes on PR #33 in 9m26s with real corpus.
Tracking: GitHub issue #5, `main` @ `beb475d` (pre-fix), `.github/workflows/compliance.yml`

---

## Symptom

On `main` HEAD `beb475d`, Compliance workflow run shows:

| Job                         | Conclusion  |
| --------------------------- | ----------- |
| Gate 1 — License Scanner    | success     |
| Gate 2 — Similarity Scanner | **skipped** |
| Compliance                  | success     |

Per `PROMPT-MANUAL.md` §4 Gate 2, every protected-branch commit needs a **success** similarity scan for clean-room legal traceability. `skipped` is not evidence the gate ran.

---

## Root cause (not `on:` / paths-filter)

Investigation on `beb475d`:

| Hypothesis              | Result                                                     |
| ----------------------- | ---------------------------------------------------------- |
| `on:` only PR, not push | **False** — `compliance.yml` has `push: branches: [main]`  |
| paths-filter            | **False** — no paths filter in workflow                    |
| `needs:` chain          | **False** — Gate 2 had no `needs`; skip was self-inflicted |
| secrets missing on push | **Partial** — corpus secret unset, but job never ran       |

**Actual cause:** Gate 2 job guard:

```yaml
if: ${{ vars.HAS_COMPLIANCE_RUNNER == 'true' }}
```

Repository variable `HAS_COMPLIANCE_RUNNER` is **unset**. Registered self-hosted runners: **0**. GitHub marks the job `skipped` instead of queueing forever.

The `Compliance` aggregate job only depended on `licenses`, so main could merge with Gate 2 skipped.

---

## Fix (workflow) — PR #6

1. Remove the `HAS_COMPLIANCE_RUNNER` skip guard — Gate 2 **always runs**.
2. Set `EDITOR_CLONE_REQUIRE_SIMILARITY=1` so `similarity-check.mjs` **fails closed** when `ReferenceEditor_CORPUS_PATH` is missing (CI = failure, not skip).
3. `Compliance` aggregate `needs: [licenses, similarity]` — cannot go green without Gate 2 success.
4. `runs-on` ternary: `compliance-machine` when `HAS_COMPLIANCE_RUNNER=true`, else `ubuntu-latest` (no infinite queue).

### Chicken-and-egg (PR #6 merge)

Ruleset requires **Compliance success**. Compliance requires **Gate 2 success**. Gate 2 fail-closes without corpus → **PR #6 cannot merge until infra exists**.

**Route A (required):** provision runner + corpus **first**, rerun PR #6 checks, then merge. See `docs/compliance/COMPLIANCE-RUNNER.md`. Do **not** ruleset-bypass or warn-only greenwash.

---

## Remediation to get green (infra)

1. Provision a self-hosted runner with labels `self-hosted`, `compliance-machine`.
2. Mount SHA-pinned ReferenceEditor corpus (see `LICENSE-POLICY.md` §6.2 corpus note).
3. Set repository **variable** `HAS_COMPLIANCE_RUNNER=true`.
4. Set repository **secret** `ReferenceEditor_CORPUS_PATH` to the mounted path (or document runner env default).
5. Add **Gate 2** to branch ruleset required checks (alongside `Compliance`) once first green run is observed.

---

## Related

- `tools/scripts/similarity-check.mjs` — `mustEnforceSimilarityGate()` when `CI` or `EDITOR_CLONE_REQUIRE_SIMILARITY=1`
- `docs/legal/LICENSE-POLICY.md` §6.2
