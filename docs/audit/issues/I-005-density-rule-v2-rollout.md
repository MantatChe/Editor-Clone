<!-- SPDX-License-Identifier: MIT -->

# I-005 — Density rule v2 rollout (per-package audit progress)

**Severity:** ⚙️ process
**Status:** walk complete (per-package coverage 28/28; tier-feedback into the script still pending — tracked in [`priority-backlog.md`](./priority-backlog.md) Tier-correction notes)
**Discovered by:** comparing main audit (`docs/audit/spec-vs-implementation.md`) vs. per-package reads of `table` and `typing`.

## Observation

The main audit's density rule (v1) classified packages by `srcLoc / testCases / testToSrcLoc`. Two case studies showed the rule mis-tags logic-dense, IO-sparse packages as 🟥 (thin):

- `table` was 🟥 in v1; deep-read showed 9 commands + rowspan-aware grid + post-fixer + Tab nav. True tier: 🟧 with depth gaps.
- `typing` was 🟧 in v1 (borderline 🟥 on test:src ratio); deep-read showed `getInsertionAttributes` with 6+ branches + drain-before-mutate range delete + `Intl.Segmenter` graphemes + macOS autocorrect quirk handling. True tier: 🟧 leaning 🟩.

## Resolution (in progress)

**Done as of 2026-06-21:**

- `tools/scripts/audit-feature-coverage.mjs` updated with rule v2:
  - New 🟦 tier: `srcLoc ≥ 1000` AND `testCases ≥ 10` AND `test:src < 0.3` — "logic-dense, needs human review".
  - 🟦 packages are not auto-classified as 🟥.
  - Main audit now emits a "Logic-dense packages flagged for human review (🟦)" table, linking to `docs/audit/per-package/<pkg>.md` when present.
- Per-package audits for `table`, `typing`, `core`, `utils`, `ui`, `widget` — see `docs/audit/per-package/`.

**Remaining 🟦 packages needing review:**

After rule v2 rerun, these packages flipped from 🟥/🟧 to 🟦 and still need file-by-file review:

| Package              | src LOC | tests | test:src | priority |
| -------------------- | ------: | ----: | -------: | -------- |
| `image`              |   2,727 |    29 |     0.22 | high     |
| `media-embed`        |   2,731 |    27 |     0.23 | high     |
| `collaboration-core` |   2,421 |    24 |     0.29 | high     |
| `code-block`         |   1,872 |    14 |     0.13 | medium   |
| `builder-ui`         |   1,302 |    10 |     0.15 | medium   |
| `list`               |   1,146 |    10 |     0.17 | medium   |
| `admonition`         |   1,033 |    12 |     0.24 | medium   |
| `list-properties`    |   1,009 |    12 |     0.21 | low      |

(`table` is 🟦 in the new output but already audited.)

## Suggested resolution

Continue the per-package audit walk in batches. The remaining 109 − 6 = 103 packages will mostly verify the density tier rather than re-classify. Track in the parent agent's TODO list, not here.

After the walk completes, write **I-007 — Audit summary & tier corrections** that reconciles all per-package verdicts back to the main audit's tier column.

## Update — walk complete (2026-06-21)

The per-package audit walk closed on 2026-06-21. All 8 packages listed above were audited, plus 20 additional non-🟦 batches covering 105+ packages total. See [`priority-backlog.md`](./priority-backlog.md) for the synthesis.

The original "remaining 🟦" table was correct at the time of writing but is now historical:

- `image` → 🟦 confirmed (see [`per-package/images.md`](../per-package/images.md))
- `media-embed` → 🟦 confirmed (see [`per-package/media.md`](../per-package/media.md))
- `collaboration-core` → 🟦 confirmed (see [`per-package/collaboration.md`](../per-package/collaboration.md))
- `code-block` → 🟧 monolith risk (filed as [I-020](./I-020-codeblock-monolith.md))
- `builder-ui` → covered in [`per-package/builder.md`](../per-package/builder.md)
- `list` / `list-properties` → both 🟦 confirmed (see [`per-package/lists.md`](../per-package/lists.md))
- `admonition` → covered in [`per-package/ergonomics.md`](../per-package/ergonomics.md)

The **remaining** process work is the script-side update so the main audit's tier column emits the human-verified tiers automatically — that is what [`priority-backlog.md`](./priority-backlog.md)'s "Tier-correction notes for `tools/scripts/audit-feature-coverage.mjs`" section covers. Out of scope for this issue; a separate slice when it lands.

## Linked spec

_(none — this is a process item)_
