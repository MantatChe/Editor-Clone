# D-003 — Audit artifacts and the clean-room boundary

**Status:** Accepted  
**Date:** 2026-06-21  
**Slices affected:** all future audit / backlog / gap-analysis artifacts; P24 phase planning; any agent run that produces "what's missing" reports

## Context

After P23 was declared functionally complete, we ran a coverage audit to identify packages that pass gates but are thin in implementation depth (the "skeleton-only" class). The first draft of that audit slipped into directly referencing upstream package structure (e.g. _"reference rich-text editor's table package has ~80 files split into table-properties, table-cell-properties, table-column-resize, …; ours has 10, so the following sub-packages are missing"_).

That phrasing is a **policy violation in two ways**:

1. **Source-shape leakage.** Specific sub-package names and file counts are not "marketing-level feature names." They describe the upstream **codebase decomposition**, which is what Class C status (`LICENSE-POLICY.md` §2.C) protects. Even if an agent has that information from training data, surfacing it inside this repo turns the repo itself into a derivative reference.
2. **Reader/Writer barrier breach.** Clean-room workflow (`LICENSE-POLICY.md` §3.1) requires a one-way flow: `Class A docs → Reader → Spec → Writer`. A high-resolution gap analysis sitting in the workspace, readable by any future agent acting as Writer, short-circuits that barrier. The Writer would now be "reading specs" that were themselves derived from upstream package shape.

This is the same risk that the similarity gate (`LICENSE-POLICY.md` §6.2) defends against at the source-code level, but at the **architecture/decomposition** level — which our existing gates do not catch.

We need audits — without them, P24 prioritization is guesswork — but they must be bounded.

## Decision

1. **Audit artifacts live in `docs/audit/`**, never in `specs/`.
   - `specs/` is Writer-facing. `docs/audit/` is Reader/PM-facing.
   - This is enforced by convention; see §Enforcement for the CI gate.

2. **Allowed inputs** to an audit document:
   - **Intra-repo evidence only**: source files, test files, frozen API reports, existing specs, README, PROMPT-MANUAL, ADRs, generated manifests.
   - **Class A feature names** at the marketing level (the names this repo's own README roadmap already uses — _e.g._ "TableColumnResize", "PasteFromOffice", "TrackChanges").
   - **No upstream package layout, file counts, directory structure, internal API names, or implementation strategies.** Even when sourced from training data, an agent must not write them down here.

3. **Banned phrasing patterns** (Compliance Reviewer rejects on sight):
   - "reference rich-text editor has N files / packages / modules for X"
   - "Upstream splits X into A, B, C"
   - "The reference implementation uses pattern Y"
   - Any table column titled `ReferenceEditor ...`, `upstream ...`, `reference ...`, `parity ...`
   - Side-by-side numeric comparisons whose right column is sourced from anywhere but this repo

4. **`specs/` files MAY NOT cite or link to `docs/audit/`.** Audits inform the architect when authoring a new spec, but the resulting spec must read as if the audit did not exist — its acceptance contract derives from product behavior, not from an upstream gap list.

5. **Audit scripts are reproducible.** Every audit document at `docs/audit/<name>.md` must be the output of a checked-in script at `tools/scripts/audit-<name>.mjs`. Hand-written audits are forbidden, because they leave no provenance trail for what data went in.

6. **Audit documents carry a compliance header** restating points 1–4 in the first section, so an agent opening one mid-task is reminded of the boundary.

## Rationale

- Keeps the Reader/Writer information flow intact even when the same human (or agent) wears both hats serially.
- Lets us _use_ the legitimate gap-analysis value of "what's still missing" without _writing down_ the upstream decomposition that gave us the answer.
- Reproducible audits (point 5) mean we can re-run the gate and diff the output, instead of trusting prose someone wrote once.
- A separate directory (`docs/audit/` vs `specs/`) is cheap, mechanically enforceable, and matches our existing convention that `docs/decisions/` lives outside `specs/` for the same reason.
- The banned-phrasing list (point 3) is the minimum signal a CI grep can catch; we accept that motivated leakage can dodge it, but most accidental leakage is exactly these phrasings.

## Consequences

- **`tools/scripts/audit-feature-coverage.mjs` (P23-followup)** is the first audit to comply with this ADR. Its checklist column lists only public feature names; its tier classification uses only intra-repo metrics.
- **P24 phase skeleton** (when drafted) must source its backlog ordering from `docs/audit/` artifacts, but slice specs in `specs/phase-24/` must rewrite acceptance criteria in product-behavior terms with **no reference back to the audit**.
- Any pull request that adds a file under `specs/` containing the substring `docs/audit/` should be rejected.
- Any pull request that adds a file under `docs/audit/` not paired with a script under `tools/scripts/audit-*.mjs` should be rejected.
- This ADR opens engine-policy debt: there is currently no automated detection of "upstream-shape leakage" in prose. Tracked below.

## Enforcement

Minimum mechanical gate (to be added in a follow-up CI slice; see follow-ups):

```bash
# Reject specs referencing audit outputs
! rg -l '^docs/audit/' specs/

# Reject audit docs without a paired script
for f in docs/audit/*.md; do
  name=$(basename "$f" .md)
  test -f "tools/scripts/audit-$name.mjs" || { echo "missing script for $f"; exit 1; }
done

# Reject banned phrasings inside docs/audit/ and specs/
rg -in 'reference-editor ?5|@reference-editor|upstream (file|files|package|packages|module|modules|repo|repository)|reference implementation' \
   docs/audit specs && { echo "banned upstream-shape phrasing"; exit 1; } || true
```

The third grep above will produce false positives on docs that legitimately mention the policy. We accept this and require those docs to live in `docs/legal/` or `docs/decisions/` (where the grep does not run), or to be added to a small allowlist when introduced.

## Related

- `docs/legal/LICENSE-POLICY.md` §2 (Three Classes of Information Sources), §3 (Clean-Room Workflow), §6.2 (similarity gate)
- `docs/prompts/PROMPT-MANUAL.md` (Reader/Writer roles, §4B Adversarial Reviewer Pass)
- `README.md` hard rule #3 (Writers work only from `specs/`)
- `docs/decisions/D-001-image-package-layout.md` (precedent for ADRs governing layout/policy across slices)
- `docs/audit/spec-vs-implementation.md` (first audit produced under this policy)
- `tools/scripts/audit-feature-coverage.mjs` (paired script)

## Follow-ups

- **F-1 (CI gate):** Land the three checks in §Enforcement as a new `pnpm ci:audit-boundary` step wired into the existing `ci:licenses` / `ci:similarity-check` block.
- **F-2 (PROMPT-MANUAL update):** Append a one-paragraph reminder to the Reader-role section: "When commissioning an audit, link it from your planning notes, **not** from any file under `specs/`."
- **F-3 (Audit corpus growth):** When P24 slices land, add per-area audits (`audit-ot-coverage.mjs`, `audit-collab-coverage.mjs`, `audit-a11y-coverage.mjs`) following the same pattern.
- **F-4 (Phrasing allowlist):** If the §Enforcement grep produces unavoidable false positives, introduce `docs/audit/.banned-phrase-allowlist` listing exact-line waivers with justification.
