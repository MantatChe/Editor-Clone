# Process debt — §4A/§4B coverage (P6-S04 … P11-S01)

**Status:** Open (as of 2026-06-15, HEAD post-F-01–F-04 fixes)
**Companion decision:** [D-002-p8-playground-integration.md](../../decisions/D-002-p8-playground-integration.md)

Implementation has reached **P11-S01**; adversarial review artifacts stop at **P6-S03**. Browser feature matrices exist for **P7/P8/P9/P10/P11** (P7/P8/P11 gates added 2026-06-14 batch).

## Review artifact matrix

Legend: ✅ committed · ⬜ missing · ⚡ fast-slice waiver eligible (§4A.4)

| Phase | Slice               | Spec                                       | `-self.md`                              | `-r2.md`                                                                                                | Browser gate        |
| ----- | ------------------- | ------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------- |
| P6    | S04 caption         | `specs/phase-6/image-caption.md`           | ⬜                                      | ⬜                                                                                                      | p6-smoke (partial)  |
| P6    | S05 alt             | `specs/phase-6/image-alt.md`               | ⬜                                      | ⬜                                                                                                      | p6-smoke (partial)  |
| P6    | S06 via URL         | `specs/phase-6/image-via-url.md`           | ⬜                                      | ⬜                                                                                                      | pointer QA          |
| P6    | S07 styles          | `specs/phase-6/image-styles.md`            | ⬜                                      | ⬜                                                                                                      | pointer QA          |
| P6    | S08 link            | `specs/phase-6/image-link.md`              | ⬜                                      | ⬜                                                                                                      | pointer QA          |
| P6    | S09 optimizer       | `specs/phase-6/image-optimizer.md`         | ⬜                                      | ⬜                                                                                                      | probe URL           |
| P7    | S01 HTML paste      | `specs/phase-7/html-paste.md`              | ⬜                                      | ⬜                                                                                                      | **p7-features**     |
| P7    | S02 Office paste    | `specs/phase-7/paste-from-office.md`       | ⬜                                      | ⬜                                                                                                      | **p7-features**     |
| P7    | S03 GDocs paste     | `specs/phase-7/paste-from-gdocs.md`        | ⬜                                      | ⬜                                                                                                      | **p7-features**     |
| P7    | S04 drag-drop       | `specs/phase-7/dragdrop.md`                | ⬜                                      | ⬜                                                                                                      | follow-up           |
| P7    | S05 paste MD        | `specs/phase-7/paste-markdown.md`          | ⬜                                      | ⬜                                                                                                      | **p7-features**     |
| P8    | S01 GHS             | `specs/phase-8/ghs.md`                     | ⬜                                      | ⬜                                                                                                      | fixture-only        |
| P8    | S02 HTML embed      | `specs/phase-8/html-embed.md`              | ⬜                                      | ⬜                                                                                                      | **p8-features**     |
| P8    | S03 comments        | `specs/phase-8/html-comments.md`           | ⬜                                      | ⬜                                                                                                      | **p8-features**     |
| P8    | S04 markdown I/O    | `specs/phase-8/markdown.md`                | ⬜                                      | ⬜                                                                                                      | excluded (conflict) |
| P8    | S05 source          | `specs/phase-8/source-editing.md`          | ⬜                                      | ⬜                                                                                                      | **p8-features**     |
| P8    | S06 enhanced source | `specs/phase-8/enhanced-source-editing.md` | ⬜                                      | ⬜                                                                                                      | excluded (conflict) |
| P8    | S07 full page       | `specs/phase-8/full-page.md`               | ⬜                                      | ⬜                                                                                                      | excluded (conflict) |
| P9    | S01–S05             | `specs/phase-9/*.md`                       | ⬜                                      | ⬜                                                                                                      | p9-features ✅      |
| P10   | S01–S06             | `specs/phase-10/*.md`                      | ⬜                                      | ⬜                                                                                                      | p10-features ✅     |
| P11   | S01 media embed     | `specs/phase-11/media-embed.md`            | ✅ [P11-S01-self.md](./P11-S01-self.md) | ✅ [P11-S01-r2.md](./P11-S01-r2.md) — F-01–F-04 fixed (2026-06-15); F-05–F-10 deferred to P11 hardening | **p11-features** ✅ |
| P11   | S02 resize          | —                                          | —                                       | —                                                                                                       | unblocked           |
| P11   | S03 styles          | —                                          | —                                       | —                                                                                                       | unblocked           |

## Recommended remediation order

1. **Browser gates** — P7 / P8 / P11 feature matrices + CI rounds ✅ (2026-06-14 batch); rounds fixed via explicit test generation.
2. **§4A self-review** — retroactive `-self.md` per slice above (batch by phase; start P6-S04–S09, then P7, P8, P9, P10 closeout, P11-S01).
3. **§4B adversarial `-r2.md`** — fresh-context reviewer pass per slice; prioritize P7-S02 (highest risk), P8-S01 (schema complexity), P11-S01, then P6-S04+.
4. **Resume feature work** — P11-S02 resize now unblocked (S01 F-01–F-04 fixed, `-r2.md` green).

## Audit note

Quarterly compliance sampling (`LICENSE-POLICY.md` §9.1) should treat this window like [PROCESS-DEBT-P1-P3.md](./PROCESS-DEBT-P1-P3.md): sample §4B once written; missing §4A stubs during fast iteration are waived only when listed here.
