# Process debt — §4A self-review waivers (P1–P3 fast iteration)

**Status:** Acknowledged process debt. §4B adversarial reports **were** committed for every slice below.

During the P1–P3 fast iteration window, §4A Self-Review Pass (`PROMPT-MANUAL.md` §4A) was skipped while §4B ran in fresh context. Retroactive `-self.md` stubs are intentionally **not** backfilled — they would add no audit signal beyond the existing `-r2.md` reports (`LICENSE-POLICY.md` §9.1 spot-review uses §4B files).

Formal waiver rule: `PROMPT-MANUAL.md` §4A.4 fast-slice exception (effective 2026-06-11).

## Slices without committed `-self.md`

### Phase 1

P1-S01, P1-S02, P1-S03, P1-S04, P1-S05, P1-S06, P1-S07, P1-S08 — each has `docs/prompts/reviews/P1-S{nn}-r2.md`.

### Phase 2

P2-S01, P2-S02, P2-S03, P2-S04, P2-S05, P2-S06, P2-S07, P2-S08 — each has `docs/prompts/reviews/P2-S{nn}-r2.md`.

### Phase 3

P3-S01, P3-S02, P3-S03 — each has `docs/prompts/reviews/P3-S{nn}-r2.md`.

P3-S04, P3-S05, P3-S06 **do** have `-self.md` (process resumed mid-phase).

## Remediation completed (2026-06-11)

- Retroactive functional specs backfilled: `specs/phase-2/*.md`, `specs/phase-3/{basic-lists,multi-block-items,todo-lists}.md`
- Phase 6 specs split under `specs/phase-6/`
- Forward specs added: `specs/phase-7/`, `specs/phase-8/`

## Audit note

Quarterly reviewer (`LICENSE-POLICY.md` §9.1 item 3): sample §4B reports from this window, not missing §4A stubs.

## Engine debt (open)

| ID                | Doc                                                                                                        | Status                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Gate 2 CI skipped | [ENGINE-DEBT-gate-2-similarity-skipped.md](./ENGINE-DEBT-gate-2-similarity-skipped.md)                     | OPEN — fail-closed workflow; corpus/runner provisioning pending (#5) |
| `p0-smoke:1539`   | [ENGINE-DEBT-p0-smoke-1539-superscript-selection.md](./ENGINE-DEBT-p0-smoke-1539-superscript-selection.md) | CLOSED — inline wholly-before/after + different-leaf grace sync      |
