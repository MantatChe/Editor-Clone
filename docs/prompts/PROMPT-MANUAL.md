# PROMPT MANUAL — Editor Clone Project

**Version**: 1.0.0
**Last updated**: 2026-06-11
**Status**: Operational handbook. Read this once end-to-end before authoring or executing any slice prompt.

---

## 0. Table of Contents

- [§1 What this manual is](#section-1)
- [§2 Mental model: Walking Skeleton + Vertical Slices](#section-2)
- [§3 The slice prompt template (canonical)](#section-3)
- [§4 The 6 quality gates](#section-4)
- [§4A The Self-Review Pass (writer's first-pass cleanup)](#section-4a)
- [§4B The Adversarial Reviewer Pass (fresh-context hostile review)](#section-4b)
- [§5 Anti-contamination rules](#section-5)
- [§6 The meta-guide: how to refine downstream prompts](#section-6)
- [§7 Tooling expectations](#section-7)
- [§8 Phase index](#section-8)
- [§9 Common failure modes and how to recover](#section-9)
- [§10 Definitions](#section-10)

---

<a id="section-1"></a>

## §1 What this manual is

This manual is the **runbook** for actually building the Editor Clone editor by directing AI agents (or human implementers) one slice at a time. The full plan was authored in `docs/architecture/Editor-Clone-Architecture.md`; this document explains _how to execute that plan_.

Read these documents in order before doing anything:

1. **`docs/legal/LICENSE-POLICY.md`** — the constitution. Hard rules that supersede everything.
2. **`docs/architecture/Editor-Clone-Architecture.md`** — the technical reference. Every prompt links back to specific chapters.
3. **This document.**
4. **`docs/prompts/phase-0-walking-skeleton.md`** — the first 10-12 fully-specified slices, ready to execute.
5. **`docs/prompts/phase-1-through-17-skeleton.md`** — the directory of all remaining slices, ready to be refined per the meta-guide in §6.

---

<a id="section-2"></a>

## §2 Mental model: Walking Skeleton + Vertical Slices

```mermaid
flowchart LR
  P0["Phase 0: Walking Skeleton<br/>(Paragraph + Bold end-to-end through every layer)"]
  P1["Phase 1: Text Formatting"]
  P2["Phase 2: Block Formatting"]
  P3["Phase 3: Lists"]
  P4["Phase 4: Links"]
  P5["Phase 5: Tables"]
  P6["Phase 6: Images"]
  P7["Phase 7: Clipboard"]
  P8["Phase 8: HTML I/O"]
  P9["Phase 9: Productivity"]
  P10["Phase 10: Page Management"]
  P11["Phase 11: Media Embed"]
  P12["Phase 12: Other"]
  P13["Phase 13: Collab Foundations (OT)"]
  P14["Phase 14: Real-time Collab"]
  P15["Phase 15: File Management"]
  P16["Phase 16: Export/Import"]
  P17["Phase 17: AI"]
  P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8 --> P9
  P9 --> P10 --> P11 --> P12 --> P13 --> P14 --> P15 --> P16 --> P17
```

### 2.1 Why Walking Skeleton first

Phase 0 builds the smallest end-to-end product that exercises every architectural layer:

- A real Editor instance
- A Model with at least Paragraph and Text nodes
- A Schema declaring what's allowed
- An Operation (`InsertOperation`, `AttributeOperation` for Bold)
- **A minimum-viable OT transform matrix** (the 6 most-frequent operation pairings) that allows two `EditorState`s to merge end-to-end — full matrix lands in P13 (architecture §3.4.1)
- A Differ
- A Conversion layer (upcast + dataDowncast + editingDowncast)
- A DomConverter + Renderer (with composition-deferral built in)
- A Plugin lifecycle
- A Command (`BoldCommand`)
- Observers: key, mouse, focus, selection, mutation, input, **composition (CJK IME)**, **touch**, **mobile selection** — full set required (architecture §3.6.4)
- A UI (toolbar with one button)
- A typing pipeline that survives IME composition at attribute boundaries
- An undo stack
- A clipboard adapter (just plain-text paste in P0)
- Two-`EditorState`-merge demo + IME keystroke replay tests as part of P0-S12 acceptance

After Phase 0, every later slice has a stable "shape" to fill in. AI cannot wander, because the conventions are visibly established.

### 2.2 Why each later phase is dependency-ordered

The order respects the natural dependency DAG:

- You cannot build Lists (P3) without Block Formatting (P2)
- You cannot build Image Captions (P6) without Block Images (which need P2-style block model)
- You cannot build Track Changes (P14) without the OT engine (P13)
- You cannot build AI Review (P17) without Comments (P14) since Review surfaces results as comments

Skipping ahead is forbidden. Reordering requires a plan amendment.

### 2.3 What a "slice" looks like physically

A slice is **one PR** that:

- Touches files only in the directories its template allows
- Adds 1-N feature(s) end-to-end (schema + conversion + command + UI + tests + demo)
- Passes the full gate set (§4)
- Receives at minimum one human review
- Lands behind a feature flag if it could conceivably interact with another in-flight slice (rare past Phase 0)

A slice typically represents 1-3 days of AI-assisted work, or 3-7 days of pure-human work.

---

<a id="section-3"></a>

## §3 The slice prompt template (canonical)

Every slice in `phase-0-walking-skeleton.md` and (later) `phase-1-through-17-skeleton.md` follows this template:

````markdown
## Slice P{phase}-S{slice}: {Feature Name}

### Status

- [ ] Spec written
- [ ] Prompt finalized
- [ ] PR opened
- [ ] PR merged

### Pre-conditions (these slices MUST be merged first)

- [ ] P0-S01 monorepo & toolchain
- [ ] P{X}-S{Y} {dependency}

### Goals (one sentence each, 1-3 sentences max)

1. {what user-visible behavior is shipped}
2. {what architectural piece is introduced or refined}

### Files this slice MAY create or modify

- `packages/{pkg}/src/{file}.ts`
- `packages/{pkg}/tests/{file}.test.ts`
- `apps/playground/slices/P{phase}-S{slice}/{file}`

### Files this slice MUST NOT touch (drift prevention)

- `packages/engine/src/model/document.ts`
- `packages/engine/src/conversion/**`
- (...lock list, varies per slice; usually equal to "every file authored by a prior slice that this slice does not extend")

### New dependencies this slice MAY add

- `{package}@{semver}` — license: {SPDX} — purpose: {one line}
- (or: "none")
- All additions must already appear in `docs/legal/LICENSE-POLICY.md` §4. CI will reject otherwise.

### Spec reference

`specs/phase-{N}/{slice-name}.md`

### Acceptance Criteria

1. **Schema**: `model.schema.checkChild(<context>, '<element>')` returns true
2. **Conversion round-trip**: given the fixtures in `packages/{pkg}/tests/fixtures/`, every `input.html` → `editor.setData(input)` → `editor.getData()` strictly equals `output.html`
3. **Demo**: `pnpm demo:slice P{phase}-S{slice}` opens a page where {specific user action} is possible
4. **Tests**: `pnpm test --filter=@editor-clone/{pkg}` is all green
5. **Regression**: `pnpm test:regression` (all prior demos, all mobile profiles) is all green
6. **IME / Composition gate** (if slice touches input / view / typing): `pnpm test:ime` is all green
7. **License gate**: `pnpm ci:licenses` passes
8. **Anti-contamination**: `pnpm ci:similarity-check` reports < 15% similarity (Tier A general code) and < 8% similarity (Tier B core algorithm files) against the ReferenceEditor reference corpus
9. **Public API**: `pnpm ci:api-extractor` reports no unintended public API changes (Changesets entry required for intentional changes)

### The Prompt (paste this verbatim into your AI agent)

> {COMPLIANCE PREAMBLE — see §5 of this manual; reproduced in full inside the prompt}
>
> {ROLE} You are a senior TypeScript engineer implementing one slice of a clean-room rewrite of a rich-text editor.
>
> {SLICE GOAL} Implement {feature} according to `specs/phase-{N}/{slice-name}.md`.
>
> {ARCHITECTURAL CONSTRAINTS}
>
> - Read `docs/architecture/Editor-Clone-Architecture.md` chapters {X.Y, A.B} before writing any code.
> - The {package name} package depends only on: {list}.
> - The Schema must be registered in `init()`, not `afterInit()`.
> - Converters use the `Conversion.for(...)` fluent API.
> - The Command lives in its own file, exported from `index.ts`.
> - The UI registration uses `editor.ui.componentFactory.add('{name}', locale => ...)`.
>
> {VALIDATION}
> When you believe you are done, run the COMPLETE gate set in order. This list
> mirrors PROMPT-MANUAL.md §4 (full gate set) and §7.1 (required scripts):
>
> 1.  `pnpm typecheck --filter=@editor-clone/{pkg}`
> 2.  `pnpm test --filter=@editor-clone/{pkg}`
> 3.  `pnpm test:fixtures --filter={feature}` # Gate 4
> 4.  `pnpm test:schema-regression` # Gate 3
> 5.  `pnpm test:regression` # Gate 5 (desktop + mobile profiles)
> 6.  `pnpm test:ime` # Gate 6 (skip ONLY if no input/view/typing code touched)
> 7.  `pnpm ci:licenses` # Gate 1
> 8.  `pnpm ci:similarity-check` # Gate 2 (tier A 15%, tier B 8%)
> 9.  `pnpm build` # Production/package build
> 10. `pnpm ci:api-extractor` # Public API surface lock
> 11. `pnpm test:p22-monkey` # Gate 7c (CI); full local bundle: `pnpm test:p22`
> 12. `pnpm test:browser` # Gate 7 (Chromium browser smoke)
> 13. `pnpm demo:slice P{phase}-S{slice}` # manual visual confirmation (if demo exists)
>     Report the literal terminal output (or the last 30 lines) for each. If any
>     fails, fix and re-run before claiming completion.
>
> {EDGE CASES}
> {list the spec's enumerated edge cases here}
>
> {OUT OF SCOPE}
> {explicitly list features-adjacent things that are NOT this slice}

### Verification Commands (full gate set, aligned with §4 and §7.1)

```bash
pnpm typecheck --filter=@editor-clone/{pkg}
pnpm test --filter=@editor-clone/{pkg}
pnpm test:fixtures --filter={feature}      # Gate 4
pnpm test:schema-regression                # Gate 3
pnpm test:regression                       # Gate 5 (desktop + mobile profiles)
pnpm test:ime                              # Gate 6 (mandatory if slice touches input/view/typing)
pnpm ci:licenses                           # Gate 1
pnpm ci:similarity-check                   # Gate 2 (tier A 15%, tier B 8%)
pnpm build                                 # Production/package build
pnpm ci:api-extractor                      # Public API surface lock
pnpm test:p22-monkey                       # Gate 7c (CI); full bundle: pnpm test:p22
pnpm test:virtual-user                     # Playwright virtual-user gate only
pnpm test:browser                          # Gate 7 (Chromium browser smoke)
pnpm demo:slice P{phase}-S{slice}          # manual visual confirmation (if a demo exists)
```
````

### §4A Self-Review Report (writer's first pass; MUST appear in PR description)

```markdown
## §4A Self-Review Pass

### Bloat check

- ...

### Restructure check

- ...

### Speed check

- ...

### Allocation check

- ...

### Re-run after §4A self-review (FULL gate set per §4 + §7.1)

- [ ] pnpm typecheck (paste tail)
- [ ] pnpm test (paste tail)
- [ ] pnpm test:fixtures (paste tail) Gate 4
- [ ] pnpm test:schema-regression (paste tail) Gate 3
- [ ] pnpm test:regression (paste tail) Gate 5
- [ ] pnpm test:ime (paste tail or "N/A" with justification) Gate 6
- [ ] pnpm ci:licenses (paste tail) Gate 1
- [ ] pnpm ci:similarity-check (paste tail) Gate 2
- [ ] pnpm ci:api-extractor (paste tail)
- [ ] Net LOC delta: +/- N
- [ ] Perf delta (if applicable): ...
```

### §4B Adversarial Reviewer Report (fresh-context; MUST appear in PR description)

```markdown
## §4B Adversarial Reviewer Pass

- Reviewer session: <link or new-context identifier>
- Reviewer model: <model used>
- Reviewer report committed at: docs/prompts/reviews/P{phase}-S{slice}-r1.md
- Verdict: BLOCKED | APPROVED-WITH-FINDINGS | APPROVED-CLEAN
- Findings addressed:
  - F1 — <one-line>: <fixed / dismissed with justification>
  - F2 — ...
- Re-ran the full gate set after addressing findings — all green:
  - [ ] pnpm typecheck (paste tail)
  - [ ] pnpm test (paste tail)
  - [ ] pnpm test:fixtures (paste tail)
  - [ ] pnpm test:schema-regression (paste tail)
  - [ ] pnpm test:regression (paste tail)
  - [ ] pnpm test:ime (paste tail or "N/A")
  - [ ] pnpm ci:licenses (paste tail)
  - [ ] pnpm ci:similarity-check (paste tail)
  - [ ] pnpm ci:api-extractor (paste tail)
- Net LOC delta after §4B fixes: +/- N (vs. post-§4A state)
- Cumulative LOC delta on this PR: +/- N (vs. base branch)
```

### Post-merge actions

- [ ] Add Changesets entry if public API surface changed
- [ ] Append to `apps/e2e/` if a new cross-cutting flow is enabled
- [ ] Update `docs/prompts/phase-1-through-17-skeleton.md` if downstream slices' pre-conditions can be tightened

````

---

<a id="section-4"></a>
## §4 The 6 quality gates

Every slice must pass all six before its PR is mergeable. They are listed in CI order (fastest failures first).

### Gate 1 — License scanner

`pnpm ci:licenses`. Implementation in `LICENSE-POLICY.md` §6.1. Fails on:
- Any direct or transitive dependency with a banned license (GPL/AGPL/LGPL/SSPL/BUSL/MPL/EUPL/CC-BY-SA/CC-BY-NC).
- Any dependency not present in the ALLOWED-DEPENDENCIES whitelist.
- Any source file importing from `@reference-editor/*` or a banned package.

### Gate 2 — Similarity scanner (two-tier)

`pnpm ci:similarity-check`. Implementation in `LICENSE-POLICY.md` §6.2. Two-tier thresholding:

- **Tier A: general source code** — fails if any 50+ token block exceeds **15% similarity** to a file in the ReferenceEditor reference corpus.
- **Tier B: core algorithm files** (the curated list in `LICENSE-POLICY.md` §6.2.B, including `transform.ts`, `differ.ts`, `schema.ts`, `upcastdispatcher.ts`, `downcastdispatcher.ts`, `htmldataprocessor.ts`) — fails at the stricter **8% similarity** threshold.
- Automatically excluded from scanning: `*.d.ts`, `*.types.ts`, generated files under `etc/`, test fixtures, `tools/` scripts, and import-only barrel files (`index.ts` files containing only `export * from ...` statements).

Rationale: standard TypeScript boilerplate (class declarations, DOM API calls, `instanceof` chains) is unavoidably similar across editor implementations and would generate constant false positives at a tight global threshold. The strict 8% applies only where independent design is genuinely expected.

### Gate 3 — Schema regression

`pnpm test:schema-regression`. A spec runs every historical fixture's `expected-model.txt` through the current Schema and asserts it remains valid. Catches the case where a new slice over-restricts the Schema and breaks a prior feature.

### Gate 4 — Golden fixtures regression

`pnpm test:fixtures`. Runs every feature's `fixtures/` directory: setData → assert Model → getData → assert HTML. Catches the case where a Conversion change subtly alters a prior feature's output.

### Gate 5 — Integration regression (two layers)

**Gate 5a — Model/integration regression (required on every PR):** `pnpm test:regression`. Vitest + happy-dom integration tests under `tests/regression/`, including the editor monkey property suite (`editor-monkey.property.test.ts`). Catches typing, selection, undo, and composition regressions without a browser.

> **Gate 5a failure protocol (mandatory):** When Gate 5a fails on `editor-monkey.property.test.ts`, treat it as a **real engine invariant bug**, not flaky noise. Reproduce with the fast-check seed/path from CI (`EDITOR_MONKEY_SEED` / `EDITOR_MONKEY_PATH` env vars supported in the test file), fix the root cause, and add a minimized regression test. **Forbidden:** `.skip`, `it.skip`, `describe.skip`, or `if (process.env.CI)` bypasses to greenwash CI. Property tests exist precisely to catch cross-command sequences that §4A/§4B miss — see §4B.10 (P6-S03 F1) and the monkey counterexample in `docs/prompts/reviews/` once filed.

**Gate 5b — Browser visual regression (required when a slice touches editing downcast, widget chrome, or toolbar UI):** `pnpm test:regression:browser` (Playwright, `apps/e2e/tests/p-visual.spec.ts` + phase smoke specs). Golden snapshots live in `apps/e2e/tests/p-visual.spec.ts-snapshots/`, **not** under `tests/regression/__screenshots__/`. Catches layout/rendering drift in real Chromium. CI truth is `*-chromium-linux.png` only; local darwin snapshots are gitignored.

Both layers must pass before merge when Gate 5b applies to the slice's file paths. Mobile-emulation matrix expansion for Gate 5b remains planned; desktop Chromium is the current enforced baseline.

> **Gate 7 selection bridge debt (resolved):** `p0-smoke:1539` — see `docs/prompts/reviews/ENGINE-DEBT-p0-smoke-1539-superscript-selection.md` (closed). Do **not** use `expect.poll` to mask selection sync bugs.

### Gate 6 — Composition / IME keystroke-replay regression (NEW)

`pnpm test:ime`. The most-bugged scenario in every web editor. Loads the demo headlessly and replays a corpus of synthesized IME composition sequences against the editable, asserting that:

1. The model after each composition matches the expected text.
2. No exception is thrown by any Observer during `compositionstart` / `compositionupdate` / `compositionend`.
3. The Renderer does NOT mutate the DOM between `compositionstart` and `compositionend`.
4. Selection inherits the **trailing-side attribute** when composition lands at an attribute boundary (e.g., Pinyin typed at the end of a `<strong>` block produces bold text).
5. Selection NEVER fires a programmatic `setBaseAndExtent` during composition.
6. The same corpus replays cleanly across all four mobile profiles (iOS Safari, Android Chrome, iPad, Android tablet) and the three desktop engines (Chromium, Firefox, WebKit).

Fixture corpus lives at `tests/ime-fixtures/{pinyin,wubi,sogou,japanese,korean,vietnamese}/*.json`. Each fixture is a JSON record of synthetic `composition*` events with timing, text, and expected resulting model.

**This gate is mandatory from Phase 0** for every slice that touches the View layer, Typing, or any text-input-related code. Slices that touch neither may skip it (the CI auto-detects via path filter).

### RCA template (CI / gate behaviour anomalies)

Use this table in `ENGINE-DEBT-*.md` or issue bodies when a required check is `skipped`, flaky, or unexpectedly `failure`. Goal: audit evidence, not PR fluff.

```markdown
## Symptom
<what GitHub / local CI shows — job name, conclusion, commit SHA>

## Hypothesis table

| Hypothesis | How verified | Result |
|------------|--------------|--------|
| `on:` trigger (push/PR/branch) | Read `.github/workflows/*.yml` `on:` block | ✅ / ❌ |
| paths-filter excluded this diff | Search workflow for `paths:` / `paths-ignore:` | ✅ / ❌ |
| `needs:` / `if:` skipped the job | Read job `needs:` + `if:` expressions | ✅ / ❌ |
| Missing secret / variable | `gh variable list`, `gh secret list`, job env | ✅ / ❌ |
| Runner label / queue | `gh api …/actions/runners`, job `runs-on` | ✅ / ❌ |
| Ruleset required check name mismatch | Compare ruleset contexts vs job `name:` | ✅ / ❌ |

## Root cause
<one sentence — the row that survived>

## Fix
<code / infra / ruleset change>

## Legal / traceability note
<for compliance gates: skipped vs failure vs success and what each means for evidence>
````

Example: `docs/prompts/reviews/ENGINE-DEBT-gate-2-similarity-skipped.md`.

### Plus — Public API surface lock

`pnpm ci:api-extractor` runs api-extractor on every package and diffs the generated `*.api.md` against the committed one. Any change requires either:

- An intentional Changesets entry (with version bump), OR
- Reverting the change.

This is not numbered as a "gate" because it produces a warning, not a hard failure — but a Changesets entry is required for merge.

---

<a id="section-4a"></a>

## §4A The Self-Review Pass (writer's first-pass cleanup)

After all six gates pass, the same writer agent (or human contributor) performs a first-pass self-review and documents findings in the PR description. This **is intentionally not enough by itself** — see §4B for why — but it catches the obvious dead code before the more expensive Adversarial Reviewer Pass kicks in.

> **Warning about LLM confirmation bias**: LLMs evaluating their own freshly-written code in the same context window exhibit strong confirmation bias. They overwhelmingly report "no bloat found" / "0 LOC delta" even when the code has obvious dead branches and premature abstractions. §4A still has value as a quick first pass — but the real discipline lives in §4B (fresh-context adversarial review). NEVER skip §4B because §4A returned "clean".

### 4A.1 Scope of self-review

The contributor re-reads every file they authored or modified and answers these questions in writing:

1. **Bloat check** — Is there any code that can be deleted without losing functionality?
   - Dead branches (conditions that are always true/false at this slice's level)
   - Unused parameters, unused imports, unreachable code
   - Re-implementations of utilities already in `@editor-clone/utils`
   - Speculative abstractions ("just in case we need it later") that no current code uses

2. **Restructure check** — Are there changes to _structure_ that reduce code volume **without breaking the public API** of this slice or any prior slice?
   - Replace 3+ near-identical helpers with one parameterized helper
   - Extract a common pattern into a private utility (kept _inside_ this slice's package; do not pollute `@editor-clone/utils` unless it's genuinely cross-cutting and pre-approved)
   - Replace an explicit class hierarchy with composition where the hierarchy adds no value
   - Replace a hand-rolled iterator with a `for..of` over `Symbol.iterator`
   - Collapse `if (x) return true; else return false` patterns
   - Remove try/catch that re-throws unchanged

3. **Speed check** — Are there obvious performance wins on hot paths?
   - Loops that recompute invariants each iteration
   - `Array.prototype.find` / `.includes` on arrays that could be `Set`s
   - JSON.parse(JSON.stringify(...)) clones that could be structural clone or a typed shallow copy
   - String concatenation in a tight loop that could be `Array.join`
   - `setTimeout(..., 0)` that could be `queueMicrotask`
   - DOM reads followed by writes that thrash layout — batch the reads first
   - Synchronous `crypto.randomUUID()` vs `nanoid` chunked generation
   - Cache results of pure functions called repeatedly with the same args (memoize, but only when measurably worthwhile)

4. **Allocation check** — Are we creating short-lived objects unnecessarily in hot paths?
   - Re-allocating the same options object on every call
   - Spreading arrays inside loops
   - Creating closures inside event handlers that fire frequently

### 4A.2 Hard rules (what the self-review must NOT do)

- **DO NOT minify, shorten variable names, or compress the source.** Readability is a non-negotiable production attribute. Variable name `i` is fine in a small loop; renaming `elementToMatch` to `e2m` is not.
- **DO NOT remove comments explaining non-obvious intent.** Self-review removes redundant code, not documentation.
- **DO NOT change the public API** of any package without a Changesets entry. If self-review suggests a public-API improvement, mention it in the PR description as a _follow-up_ and open a separate proposal PR.
- **DO NOT introduce new dependencies.** A self-review that proposes `we should use lodash.memoize here` must check the whitelist first; if not listed, propose separately.
- **DO NOT regress any gate in the full gate set.** After the self-review's structural changes, re-run all gates and re-attach their output.

### 4A.3 The self-review report (paste into PR description)

Every PR description ends with this section, even if the answer is "no changes":

```markdown
## Self-Review Pass

### Bloat check

- {bullet list of removals, or "no bloat found"}

### Restructure check

- {bullet list of refactors with size impact: "-23 LOC", "merged 4 helpers into 1", etc.}

### Speed check

- {bullet list of hot-path improvements with rough complexity notes: "O(n^2) -> O(n) via Set lookup"}

### Allocation check

- {bullet list, or "no excess allocations identified in hot paths"}

### Re-run after self-review (FULL gate set per §4 + §7.1)

- [ ] `pnpm typecheck --filter @editor-clone/<pkg>` (paste tail)
- [ ] `pnpm test --filter @editor-clone/<pkg>` (paste tail)
- [ ] `pnpm test:fixtures --filter <feature>` (paste tail) Gate 4
- [ ] `pnpm test:schema-regression` (paste tail) Gate 3
- [ ] `pnpm test:regression` (paste tail) Gate 5
- [ ] `pnpm test:ime` (paste tail or "N/A — no input/view/typing code touched") Gate 6
- [ ] `pnpm ci:licenses` (paste tail) Gate 1
- [ ] `pnpm ci:similarity-check` (paste tail) Gate 2 (tier A 15%, tier B 8%)
- [ ] `pnpm ci:api-extractor` (paste tail)
- [ ] Net LOC delta after self-review: {+/- N lines vs. first commit of this PR}
- [ ] Perf delta (if applicable): {report from `pnpm bench --filter <pkg>` if a benchmark exists}
```

### 4A.4 When to skip self-review

**Default:** Never. Even trivial slices (one-line bugfixes) must include the report — most lines say "no changes", which is fine.

**Fast-slice waiver (process exception):** §4B adversarial review remains mandatory. §4A may be waived **before merge** when **all** of the following hold:

1. The writer is a designated senior human maintainer **or** a senior model explicitly assigned in the slice prompt.
2. §4B runs in a **different session and preferably a different model family** than the writer (§4B.2).
3. The PR description contains a `§4A: FAST-SLICE-WAIVER` block with one-line justification.
4. The merged §4B report is committed at `docs/prompts/reviews/P{phase}-S{slice}-r2.md` (or `-rN.md`).

Merged slices that shipped without §4A before this rule existed are indexed in `docs/prompts/reviews/PROCESS-DEBT-P1-P3.md`. Do **not** retroactively fabricate `-self.md` stubs for them. New slices must not use the waiver without meeting all four conditions above.

### 4A.5 Anti-patterns the self-review must reject

- **Premature abstraction**: "I noticed a pattern; I extracted a generic `processItems(item, opts)` that's used in exactly two places with different opts shapes." → Inline both call sites; come back when there are 3+ callers with stable shape.
- **Premature memoization**: "I added an LRU cache around a function called once per render." → Remove.
- **Class explosion**: "I split a 60-line class into 5 classes." → Re-collapse unless the seams reflect a real abstraction boundary.
- **Goldplating**: "I added a `LoggerInterface` for future debugging." → Remove; use the existing `EditorCloneError` mechanism, or open a separate proposal.

### 4A.6 Benchmarks (when required)

A handful of engine modules earn dedicated benchmarks because they sit on every keystroke:

| Module                     | Benchmark                         | Budget              |
| -------------------------- | --------------------------------- | ------------------- |
| Operation `_execute`       | 10k inserts of 1 char each        | < 50 ms             |
| Differ                     | 1000-op batch processed           | < 20 ms             |
| Renderer                   | 1000-node mutation reconciliation | < 16 ms (one frame) |
| Upcast (HTML→Model)        | 50 KB Word-pasted HTML            | < 100 ms            |
| Downcast (Model→HTML data) | 1000-paragraph document           | < 50 ms             |

Slices touching these modules MUST include benchmark runs in their self-review report. Use `vitest bench`. Budgets that regress more than 10% require a justification in the PR (and either fix the regression, or update the budget with reviewer approval).

---

<a id="section-4b"></a>

## §4B The Adversarial Reviewer Pass (fresh-context hostile review)

This is the real teeth of the code-quality discipline. The Self-Review Pass (§4A) suffers from confirmation bias because the writer agent is evaluating its own work in the same context window. The Adversarial Reviewer Pass solves this by:

1. **Decoupling generation from review**: a brand-new AI session is spawned with zero memory of how the code was produced.
2. **Hostile role priming**: the reviewer is told it is a "merciless senior staff engineer" whose default assumption is that the code is wrong, bloated, or slow until proven otherwise.
3. **Structured input/output**: the reviewer ingests the diff + final files + §4A self-review report (as a target to attack), and outputs a structured review with file:line citations and concrete proposed patches.
4. **Mandatory cycle**: the writer must address every reviewer finding (fix or explicit justified dismissal) and re-run all six gates before the PR is mergeable.

### 4B.1 When this pass runs

After §4A self-review and before merge. The writer agent stops, commits, opens the PR, and triggers the reviewer.

### 4B.2 How to spawn the fresh context

- **In Cursor IDE**: invoke the Task tool with `subagent_type="generalPurpose"`. The subagent gets a fresh context with no memory of the writer's session.
- **In a chat client**: open a brand-new chat session and paste the §4B.4 prompt verbatim. Do NOT continue the writer's session.
- **In a CI / scripted environment**: a fresh API call to the LLM provider with no conversation history. The provider's system/developer prompt is the §4B.4 canonical text.
- **Model diversification (recommended, not required)**: if the writer used model X (e.g., Claude), prefer a different model family (e.g., GPT or Gemini) for the reviewer to break shared-model blind spots. Same model is acceptable; same session is forbidden.

### 4B.3 What the reviewer is given as input

Three things, in this exact order:

1. The PR diff in unified format (`git diff main...HEAD`).
2. The full final contents of every file changed by the PR (so the reviewer has full context, not just the diff hunks).
3. The writer's §4A Self-Review Report from the PR description (so the reviewer can specifically challenge "no bloat found" and similar assertions).

Plus: pointers to `LICENSE-POLICY.md`, `Editor-Clone-Architecture.md`, this manual's §4A, `docs/legal/ALLOWED-DEPENDENCIES.yaml`. These are READ-ONLY context for the reviewer.

### 4B.4 The canonical reviewer prompt (copy this verbatim)

```
You are a merciless senior staff engineer performing an adversarial code review
of one PR in the Editor Clone project. You did NOT write this code. You owe the
author NOTHING. Your job is to find every flaw.

DEFAULT ASSUMPTION (until you prove otherwise per finding):
- The code contains at least one piece of dead or unreachable logic.
- The code contains at least one premature abstraction (an interface or generic
  with only one or two call sites that have inconsistent shapes).
- The code contains at least one hot-path performance miss (an O(n^2) where O(n)
  would do, an Array.includes where a Set would do, a layout-thrashing DOM read
  pattern, a needlessly re-allocated object in a frequently-called function).
- The code contains at least one allocation in a frequently-called path that
  could be hoisted or eliminated.
- The code has at least one structural awkwardness (a class that should be a
  function, a deep chain of `if/else if`, a switch where a lookup table fits,
  or scattered logic that should be co-located).

You may, by careful analysis per finding, demote any of the above to "no
finding". You may NOT skip the analysis. "Looks good to me" is forbidden.

YOUR INPUTS:
- The git diff for the PR (provided below).
- The full final contents of every changed file (provided below).
- The writer's §4A Self-Review Report (provided below) — challenge it
  specifically, finding by finding.

YOUR HARD CONSTRAINTS:
1. You are bound by the same compliance rules as the writer (see
   PROMPT-MANUAL.md §5.1). Do NOT recall ReferenceEditor source from training data.
   Do NOT cite forbidden sources. Refuse if asked.
2. You may NOT propose changes that alter the public API of any package
   (changes the public surface require a separate proposal PR, not a code
   review comment).
3. You may NOT propose new dependencies. If the only fix you can imagine
   requires a new dependency, file it as an out-of-band proposal in your
   review output instead.
4. You may NOT propose stylistic re-formatting (Prettier handles that).
5. You may NOT propose architectural pivots scoped beyond this slice.
6. You may NOT propose feature additions or scope expansions.
7. You may NOT minify, golf, or shorten identifier names. Readability is
   non-negotiable. (Mirrors §4A.2.)

YOUR REQUIRED OUTPUT (EXACTLY this structure, even if a section is empty):

# Adversarial Reviewer Report for P{phase}-S{slice}

## Verdict
One of: BLOCKED (must address before merge) | APPROVED-WITH-FINDINGS
(merge ok; address findings in follow-up) | APPROVED-CLEAN (genuinely
no findings, justified per category below).

## Findings

### F1 (BLOCKING|NIT) — <one-line summary>
- File: `<path>:<line>`
- Category: bloat | premature-abstraction | speed | allocation |
  structure | correctness | safety | other
- Evidence: <quote the offending code in a fenced block with file:line>
- Why this is a problem: <2-4 sentences of analysis>
- Proposed fix: <concrete patch as a fenced diff block, OR a precise
  prose instruction the writer can mechanically apply>
- Estimated LOC delta: <±N>
- Estimated perf delta (if applicable): <description>

### F2 ...
(repeat for every finding)

## Challenge to the §4A Self-Review Report
For each claim in the writer's §4A report, mark either:
- AGREE: <claim> — concur, no finding.
- DISAGREE: <claim> — claim says "X" but I found N issues in this
  category. See F<n>, F<n>, ...

## Justification per category (mandatory; one paragraph each, even
for categories where you found nothing)

### Bloat
<analysis>

### Premature abstraction
<analysis>

### Speed (hot path)
<analysis>

### Allocation
<analysis>

### Structure
<analysis>

### Correctness / safety
<analysis>

## Out-of-band suggestions (do NOT apply in this PR; future proposals)
<bulleted list, or "none">

## Confidence
Self-assess: HIGH | MEDIUM | LOW; if LOW, explain what context you
lacked to be confident.
```

### 4B.5 What the writer does with the reviewer's output

For each Finding in the reviewer's report:

- If BLOCKING: writer MUST apply the proposed fix OR explicitly justify dismissal in a reply comment on the review. The justification must be specific ("This is fine because X"). Hand-waving ("the reviewer is being overly strict") is grounds for re-running another reviewer with a different model.
- If NIT: writer addresses if cheap; otherwise opens a follow-up issue and links it from the PR.

After addressing findings, the writer **re-runs all six gates** and pastes a fresh verification block. PR description gets updated with:

```markdown
## §4B Adversarial Reviewer Pass

- Reviewer session: <link to chat or task ID, or "fresh API session 2026-06-05T09:42Z">
- Reviewer model: <model name>
- Reviewer report: docs/prompts/reviews/P{phase}-S{slice}-r1.md (committed to repo)
- Findings addressed: F1, F3, F4 (fixes), F2 (dismissed — justification: …)
- Re-ran the full gate set after addressing — all green (paste tails)
```

The reviewer report is committed to `docs/prompts/reviews/P{phase}-S{slice}-rN.md` (one file per review round) for audit and historical learning.

### 4B.6 When the reviewer says "BLOCKED" repeatedly

If a third reviewer pass also produces BLOCKING findings the writer cannot resolve, **stop and ask a human reviewer**. Do not keep cycling. This usually means the slice's spec is ambiguous or the slice scope is too large; revisit the spec.

### 4B.7 Anti-patterns the reviewer must avoid

The reviewer's prompt explicitly forbids these (the prompt enforces in writing; the maintainer enforces in audit):

- **Rubber-stamping**: producing "APPROVED-CLEAN" without justification per category. Rejected on audit.
- **Nitpicking style**: comments about brace placement, comment wording, or naming aesthetics. Prettier owns these.
- **Scope creep**: proposing rewrites of code not changed in this PR.
- **Feature requests**: "while you're at it, please also implement X."
- **Stack reordering**: "this whole file should use a different library." Out-of-band proposal only.
- **Vague feedback**: "this might be slow." Must be specific with file:line + measurement intuition.

### 4B.8 Reviewer audit

Quarterly, the project's lead engineer samples 10 random `docs/prompts/reviews/*.md` files and re-evaluates whether the reviewer's findings were correct and the writer's responses justified. Patterns of rubber-stamping or persistent disagreement are escalated.

### 4B.9 Cost note

This pass effectively doubles the LLM tokens per slice. That cost is the price of robustness. If token budget is constrained, the §4B pass is the LAST thing to cut, not the first.

### 4B.10 Documented value evidence (case study: P6-S03 F1)

When someone asks whether the adversarial reviewer pass is performative — a checkbox, a rubber stamp, or "the same model talking to itself" — cite this case. It is a **real merge blocker** that §4A and the writer's first-round human review both missed, and that only surfaced when a **fresh-context §4B reviewer** walked event callbacks in timeline order.

**Slice:** P6-S03 — `@editor-clone/image-resize` (corner-handle resize).  
**Report:** `docs/prompts/reviews/P6-S03-r2.md` (Task subagent, 2026-06-11).  
**Fix commit:** `95d7f1d` (post-review patch in the same PR stack).

**The bug (F1, BLOCKING):** In `_syncResizeHandles`, the code assigned `this._trackedImage = image` _before_ computing which widget to clear. The cleanup branch compared against `_trackedImage` after overwrite, so `previous` was always `null`. When selection moved from image A → image B, A kept four orphan resize handles in the editing view. Repeated A/B/C switches accumulated **N sets of handles** in the DOM. Dragging an orphan handle could resize the wrong model element (handle geometry from A, `_trackedImage` pointing at B).

**Why §4A missed it:** The writer's FAST-SLICE-WAIVER report correctly claimed mapper+domConverter DOM lookup, zero-delta pointerup, Escape cancel, and 16+ vitest tests — all true for the **single-image happy path**. §4A optimizes for structural issues (dead code, wrong abstraction, missing tests for named scenarios). It does not force a line-by-line **state-machine replay** of every selection-change callback.

**Why the first human review missed it:** That pass focused on structural defects (`findImageDomByIndex` index lookup, package split per D-001, test coverage gaps, spec status). F1 is not a package-layout or API-shape problem; it is an **ordering bug in one assignment** (`_trackedImage` set too early). Nothing fails on first click; failures appear only after **multiple selection switches** or long-session e2e — exactly the class of bug single-path tests and same-session review under-sample.

**Why §4B caught it:** The fresh reviewer was primed to treat "handle lifecycle on deselect" as a correctness category, read `_syncResizeHandles` without memory of why the line order "looked fine" during implementation, and traced: selection changes → `_trackedImage` updated → cleanup branch → **branch always dead**. The proposed fix (capture `previousImage` before assignment; resolve drag target from handle DOM via mapper) was mechanical and verified by a new vitest ("clears handles on the previous image when selection moves to another image") — 17/17 image-resize tests green post-fix.

**Takeaway for process skeptics:**

| Review stage                 | What it catches well                                              | What P6-S03 F1 illustrates it misses              |
| ---------------------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| §4A (same session)           | Obvious bloat, missing named AC tests, spec drift                 | Subtle state ordering when the happy path "works" |
| First human pass (same head) | Architecture, test matrix gaps, public API                        | Multi-step UI state bugs needing timeline replay  |
| §4B (fresh context)          | Dead branches, event-order bugs, "tests comprehensive" overclaims | — (this is the pass that found F1)                |

§4B is not guaranteed to find every bug. It **is** guaranteed to break writer confirmation bias often enough to pay for itself. **Do not skip §4B because §4A returned clean.** P6-S03 is the canonical counterexample: APPROVED-WITH-FINDINGS, one BLOCKING fix, merge-ready after fix — exactly the intended outcome.

Quarterly reviewer audit (§4B.8) should treat committed `-rN.md` reports like P6-S03-r2 as **positive evidence** when findings were real, fixed, and gate-verified — not only as failure mode when rubber-stamping occurs.

---

<a id="section-5"></a>

## §5 Anti-contamination rules

### 5.1 The compliance preamble (canonical text)

This block is the single source of truth. Every slice prompt MUST begin with these exact words (also reproduced in `LICENSE-POLICY.md` §8 for legal cross-reference):

```
You are implementing one slice of a clean-room rewrite of a rich-text editor
that aims to be functionally compatible with reference rich-text editor. The project itself
ships under MIT license and must remain commercially usable in closed-source
products.

HARD COMPLIANCE RULES (violating any of these is an instant failure):

1. You MUST NOT read, browse, fetch, paste, recall verbatim, or refer to any
   source code from:
   - any `@reference-editor/*` npm package
   - `github.com/reference-editor` (any repository)
   - any project licensed under GPL, AGPL, LGPL, SSPL, BUSL, MPL, EUPL,
     CC-BY-SA, CC-BY-NC, or any proprietary license
   - any project whose license you cannot identify

2. If you happen to recall specific code from any of the above from your
   training data, you MUST refuse to reproduce it and re-derive the solution
   from first principles using only the Functional Spec below, W3C/WHATWG
   specifications, and your general knowledge of editor architecture.

3. You MAY consult:
   - this repo's own files (which by construction are clean-room MIT)
   - this slice's Functional Spec
   - W3C / WHATWG specifications
   - the project's `docs/architecture/Editor-Clone-Architecture.md`
   - conceptual prose (NOT code) from ProseMirror Guide, Lexical Docs,
     Slate Docs
   - academic papers on OT, CRDT, rich-text editing

4. You MAY only add npm dependencies that appear in
   `docs/legal/LICENSE-POLICY.md` Section 4 (ALLOWED-DEPENDENCIES).
   Proposing a new dependency requires a separate proposal PR.

5. Before claiming this slice is done, you MUST run the COMPLETE gate set
   (aligned with PROMPT-MANUAL.md §4 and §7.1; if any command is missing
   from this list it is a manual-bug, please surface it):
   - `pnpm typecheck --filter=@editor-clone/<package>`
   - `pnpm test --filter=@editor-clone/<package>`
   - `pnpm test:fixtures --filter=<feature>`       (Gate 4)
   - `pnpm test:schema-regression`                  (Gate 3)
   - `pnpm test:regression`                         (Gate 5; runs all mobile + desktop profiles)
   - `pnpm test:ime`                                (Gate 6; skip only if slice touches no input / view / typing)
   - `pnpm ci:licenses`                             (Gate 1)
   - `pnpm ci:similarity-check`                     (Gate 2; two-tier 15% / 8%)
   - `pnpm ci:api-extractor`                        (Public API surface lock)
   - `pnpm demo:slice P{phase}-S{slice}`            (manual visual confirmation, if a demo exists for this slice)
   ...and report each result.

6. If the Spec is ambiguous, ask a clarifying question. Do NOT improvise based
   on what you think reference rich-text editor does — instead surface the ambiguity.

7. Every new file you create MUST start with the SPDX header:
   // SPDX-License-Identifier: MIT

PERFORMANCE & LEANNESS RULES (writer's first-pass self-review THEN mandatory
fresh-context adversarial reviewer — see PROMPT-MANUAL.md §4A and §4B):

8. After all six gates pass, you MUST perform a SELF-REVIEW PASS (writer's
   first pass; you are doing this here in your own session) over every file
   you authored or modified, looking for:
   (a) BLOAT — code that can be deleted with zero behavior change.
   (b) RESTRUCTURE — code volume that can be reduced through cleaner structure
       (merging near-identical helpers, removing premature abstractions, etc.)
       WITHOUT changing the public API and WITHOUT breaking any prior slice.
   (c) SPEED — obvious performance wins on hot paths (O(n^2) -> O(n) with a
       Set, avoid layout thrash, batch DOM reads, etc.)
   (d) ALLOCATION — short-lived objects in hot paths that can be avoided.

   Be honest with yourself: a "no findings" report in your own session is
   suspicious and the §4B reviewer will challenge it specifically.

9. You MUST NOT minify, golf, or shorten identifier names. Readability is
   non-negotiable. A leaner *structure* is the goal; cryptic one-liners
   are NOT. (Applies to §4A and §4B both.)

10. You MUST NOT change the public API of any package. If you see a public-API
    improvement, mention it as an "out-of-band suggestion" — do not act on it.

11. You MUST NOT introduce new dependencies during self-review. Dependency
    additions go through a separate proposal PR (see Rule 4).

12. After your §4A self-review's changes, you MUST RE-RUN ALL VERIFICATION
    COMMANDS from Rule 5 and report each result a second time.

13. In your final message, you MUST produce the §4A Self-Review Report in
    the exact format from §4A.3 (PROMPT-MANUAL.md), including the net LOC
    delta between your first commit on this branch and the post-§4A state.

14. STOP. You are now done with the writer's pass. DO NOT continue to also
    perform the §4B Adversarial Reviewer Pass yourself — that is forbidden
    because of confirmation bias. Your final message MUST contain:
    (a) the §4A Self-Review Report;
    (b) the post-§4A re-run gate results;
    (c) the literal instruction: "READY FOR §4B ADVERSARIAL REVIEWER PASS.
        Please spawn a fresh AI session (Task tool with subagent_type=
        generalPurpose, OR a brand-new chat session, OR a fresh API call
        with zero conversation history). Paste the canonical reviewer
        prompt from PROMPT-MANUAL.md §4B.4 verbatim, then paste the git
        diff and the changed files, and run the review."
    (d) the PR URL or a "ready to open PR" link.
    Do NOT proceed past this point in the same session.
```

### 5.2 Operational rules for human prompt authors

- **Never** paste ReferenceEditor source into the prompt context (chat, comments, file you ask the AI to read).
- **Never** ask the AI "how does ReferenceEditor do X?" — instead ask "given the Spec, what's a clean way to implement X?"
- **Never** include screenshots of ReferenceEditor source.
- **Always** include the Functional Spec file path in the prompt; the spec is the only allowed information channel about behavior.
- **Always** include the architecture chapter references.
- **Always** include the verification commands list.

### 5.3 Operational rules for AI agents (what we tell them, and check for)

- The AI must refuse if a user pastes ReferenceEditor source.
- The AI must refuse to recall and reproduce ReferenceEditor algorithms verbatim; if it suspects training-data overlap, it should narrate the algorithm in its own words and implement from the narration.
- The AI must run the verification commands and report results before declaring the slice done.
- The AI must produce a `// SPDX-License-Identifier: MIT` header on every new file.

### 5.4 How we audit

- Every PR's commits are spot-checked for `// from Editor` / `// adapted from reference-editor` markers (CI catches these but humans should too).
- Every quarter, the Compliance Reviewer (per `LICENSE-POLICY.md` §9) samples 5 random PRs and inspects for suspicious similarity beyond the automated threshold.
- Any contributor (human or AI session) found to have read ReferenceEditor source during the slice is asked to recuse from the implementation; another contributor reimplements the slice from scratch.

---

<a id="section-6"></a>

## §6 The meta-guide: how to refine downstream prompts

We deliberately do NOT pre-write the full prompt body for every slice past Phase 0. The reason: downstream prompts should reference the _actual_ API surface produced by upstream slices, not the projected one. If you pre-write all slices, the early-slice prompts will be subtly inconsistent with later realities.

### 6.1 When you reach a new phase

Before starting the first slice of a new phase:

1. **Refresh your architectural mental model**: re-read the relevant chapter of `Editor-Clone-Architecture.md` (Chapter index in §8 below).
2. **Audit the public API of completed packages**: `pnpm ci:api-extractor --refresh` and look at the `*.api.md` files. You're about to reference these by name.
3. **Write the Functional Specs**: create `specs/phase-{N}/{slice}.md` for each slice in the phase using the template at the bottom of this section.
4. **Fill in the prompt skeletons** in `phase-1-through-17-skeleton.md`: replace each slice's "TBD" prompt body with a concrete prompt referencing the real API names from step 2.
5. **Tighten the file lists**: now that the engine/core API is concrete, you know exactly which files each slice should touch.

### 6.2 When you reach a new slice within a phase

1. **Re-read the prior slice's PR diff** to understand exactly what's now possible.
2. **Pull the prompt skeleton** from `phase-1-through-17-skeleton.md` and copy it into a working scratch file.
3. **Fill in concrete API names** wherever the skeleton uses placeholders.
4. **Run the prompt** against your AI agent.
5. **When done**, archive the actual prompt you used into `docs/prompts/archives/P{phase}-S{slice}.md` for audit traceability.

### 6.3 Spec template (clean-room artifact)

Located at `specs/phase-{N}/{slice}.md`:

```markdown
# Spec: {Feature Name}

## Behavior

{Plain English description of what the user can do.}

## Schema additions

- New element(s): {names, allowed parents, allowed children}
- New attribute(s): {names, allowed-on, value type}

## Conversion rules

### Upcast (View → Model)

- {pattern} → {model node}

### Downcast (Model → View)

- Data variant: {model} → {view}
- Editing variant: {model} → {view} (with any editing-only affordances)

## Commands

- `{commandName}`:
  - args: {if any}
  - isEnabled when: {condition}
  - effect: {model mutation description}
  - value (if observable): {what it reflects}

## UI surfaces

- Toolbar button: name, icon, label, tooltip, shortcut
- Balloon / dropdown / dialog: as applicable

## Edge cases

- Selection at element boundaries
- Inside read-only regions
- During IME composition
- Inside a collapsed selection
- With undo/redo
- With clipboard paste
- With collaboration markers in range

## I/O examples

### Input HTML → Model → Output HTML

{2-5 examples, including edge cases}

## Out of scope

- {explicit non-goals}

## References (Class A only — see LICENSE-POLICY.md §2)

- W3C: {url}
- ReferenceEditor public docs: {url to prose page}
```

### 6.4 Anti-pattern: pre-writing all prompts

If you ever feel tempted to write all 100 prompts at once, recognize this as Anti-Pattern #1. The signs:

- Later slice prompts reference imaginary API names
- File path placeholders multiply
- The slice file lists are over-broad ("anything in `engine/`") because you didn't know

The cure: keep the _skeleton_ up to date, but refine prompt bodies one phase at a time.

---

<a id="section-7"></a>

## §7 Tooling expectations

Before running the first slice, ensure your local environment matches:

| Tool                | Version  | Install                                    |
| ------------------- | -------- | ------------------------------------------ |
| Node.js             | 22.x LTS | `nvm install 22 && nvm use 22`             |
| pnpm                | 9.x      | `npm i -g pnpm@9`                          |
| Playwright browsers | latest   | `pnpm exec playwright install --with-deps` |
| Git                 | 2.40+    | system                                     |

Recommended IDE: Cursor (or any editor with strong TS LSP). Configure auto-format on save with the project's Prettier config.

### 7.1 Required pnpm scripts (each package root)

These are referenced repeatedly in prompts and gates. They must exist in `package.json` after Phase 0:

| Script                        | Gate   | What it does                                                                                                           |
| ----------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`              | —      | `tsc --noEmit` across all packages                                                                                     |
| `pnpm test`                   | —      | Vitest run, supports `--filter=@editor-clone/<pkg>`                                                                       |
| `pnpm test:fixtures`          | Gate 4 | Runs only fixture round-trip specs                                                                                     |
| `pnpm test:schema-regression` | Gate 3 | Runs schema regression suite (every historical fixture model re-validated through current schema)                      |
| `pnpm test:regression`        | Gate 5 | Runs Playwright demo regression across desktop + mobile profiles (iPhone 15 Pro / Pixel 8 / iPad Pro / Android tablet) |
| `pnpm test:ime`               | Gate 6 | Replays the synthetic IME composition fixture corpus against the editor demo across all mobile + desktop profiles      |
| `pnpm ci:licenses`            | Gate 1 | License gate (LICENSE-POLICY.md §6.1)                                                                                  |
| `pnpm ci:similarity-check`    | Gate 2 | Two-tier similarity gate (LICENSE-POLICY.md §6.2: 15% general, 8% core-algorithm files)                                |
| `pnpm ci:api-extractor`       | —      | Public API lock check; diffs against committed `*.api.md` snapshots                                                    |
| `pnpm test:p22`               | —      | Full QA bundle: build, headless monkey, performance budget, visual policy, and virtual-user browser gate              |
| `pnpm test:p22-monkey`        | Gate 7c | CI default: headless `editor-monkey` + Playwright virtual-user gate (`selection-regression`, p-monkey, coverage, trace) |
| `pnpm test:virtual-user`      | —      | Playwright virtual-user gate only (same browser specs as `test:p22-monkey:browser`)                                    |
| `pnpm test:browser`           | Gate 7 | Runs the canonical Playwright browser smoke gate in real Chromium                                                      |
| `pnpm demo:slice <ID>`        | —      | Vite dev server pointed at `apps/playground/slices/<ID>/`                                                              |
| `pnpm build`                  | —      | Turbo `build` task                                                                                                     |
| `pnpm changeset`              | —      | Authors a Changesets entry                                                                                             |

---

<a id="section-8"></a>

## §8 Phase index

| Phase | Topic                                                                      | Architecture chapters                                        | Slice count | Estimated effort                                                                        |
| ----- | -------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------- | --------------------------------------------------------------------------------------- |
| 0     | Walking Skeleton (incl. minimum-viable OT + Touch/IME observers)           | All (Ch. 1-9 read-through; Ch. 3 deep, esp. §3.4.1 + §3.6.4) | 14          | 6-8 weeks                                                                               |
| 1     | Text Formatting                                                            | Ch. 3.7 (Conversion), Ch. 4 (Commands)                       | 8           | 2-3 weeks                                                                               |
| 2     | Block Formatting                                                           | Ch. 3.2 (Model), Ch. 3.7                                     | 8           | 2-3 weeks                                                                               |
| 3     | Lists                                                                      | Ch. 3.2, Ch. 4                                               | 6           | 3-4 weeks                                                                               |
| 4     | Links + Bookmarks                                                          | Ch. 3.7, Ch. 5                                               | 4           | 1-2 weeks                                                                               |
| 5     | Tables                                                                     | Ch. 3.2, Ch. 3.6 (View), Ch. 5                               | 8           | 4-6 weeks                                                                               |
| 6     | Images                                                                     | Ch. 3.6, Ch. 5, widget system                                | 9           | 4-6 weeks                                                                               |
| 7     | Clipboard hardening                                                        | Ch. 7 (Data formats), Ch. 10 R3                              | 5           | 3-4 weeks                                                                               |
| 8     | HTML I/O                                                                   | Ch. 7                                                        | 7           | 3-4 weeks                                                                               |
| 9     | Productivity                                                               | Many chapters                                                | 12          | 6-8 weeks                                                                               |
| 10    | Page Management                                                            | Ch. 3, Ch. 5                                                 | 6           | 4-6 weeks                                                                               |
| 11    | Media Embed                                                                | widget system                                                | 3           | 1-2 weeks                                                                               |
| 12    | Other                                                                      | Ch. 5                                                        | 4           | 1-2 weeks                                                                               |
| 13    | Collab foundations (OT matrix completion, beyond P0 minimum-viable subset) | Ch. 6, §3.4.1                                                | 8           | 4-6 weeks (smaller than originally projected because minimum-viable OT now lands in P0) |
| 14    | Real-time Collab                                                           | Ch. 6                                                        | 6           | 8-12 weeks                                                                              |
| 15    | File Management                                                            | (mostly server-side)                                         | 4           | 4-6 weeks                                                                               |
| 16    | Export/Import                                                              | (server-side rendering)                                      | 4           | 6-8 weeks                                                                               |
| 17    | AI                                                                         | (provider abstraction)                                       | 5           | 4-6 weeks                                                                               |

Total: 80-120 slices over 12-24 months depending on team size.

---

<a id="section-9"></a>

## §9 Common failure modes and how to recover

### F1 — AI produces code that imports `@reference-editor/*`

CI Gate 1 catches this. Recovery:

1. Revert the offending commit.
2. Re-run the slice with an emphasized preamble: "You previously attempted to import from @reference-editor/\*. This is forbidden. Do not do it again."
3. If it recurs, switch to a different AI model.

### F2 — AI's implementation has > 5% similarity to ReferenceEditor

CI Gate 2 catches this. Recovery:

1. Identify the high-similarity block.
2. Manually re-implement from the Spec without consulting any reference.
3. Re-run Gate 2.

### F3 — AI claims completion without running the verification commands

Recover by sending: "Please paste the literal terminal output of each verification command in §4. Without that I cannot accept this slice."

### F4 — AI invents APIs that don't exist

Symptom: imports from non-existent files; calls methods that don't appear in any package.
Recovery: refresh `pnpm ci:api-extractor`, re-prompt with the actual public API surface attached.

### F5 — A new slice breaks a prior demo (Gate 5 red)

Recover by:

1. Identify the regressing demo.
2. Determine whether the regression is intentional (then update the golden screenshot via `pnpm test:regression --update-snapshots` + human review) or an accident (then fix the slice).

### F6 — Schema regression (Gate 3 red)

Symptom: a prior feature's fixture no longer round-trips through the new Schema.
Recovery: the slice introduced an over-restrictive Schema rule. Either weaken the rule or scope it to only the new element.

### F7 — Slice file diff includes files in the MUST NOT TOUCH list

Recover by: rejecting the PR; instructing the AI to use the explicit hooks/extension points provided by the locked module.

### F8 — Two slices running in parallel collide

Recover by: enforcing strict serialization within a phase (don't parallelize within phases that share the same engine surfaces).

### F9 — §4B Reviewer rubber-stamps with "APPROVED-CLEAN" and no per-category justification

Symptom: `docs/prompts/reviews/P{phase}-S{slice}-r1.md` is suspiciously short, contains no F1/F2 findings, and the "Justification per category" section has one-line entries like "all good".

Recovery:

1. Reject the review (do not merge).
2. Spawn a NEW reviewer session — different AI model if possible.
3. In the reviewer prompt, add: "PRIOR REVIEWER SUSPECTED OF RUBBER-STAMPING. You are paid to find at least 3 findings. If you genuinely find none, your per-category justification must be ≥150 words each, citing specific lines you considered and rejected as findings."
4. Commit the new report as `-r2.md`.

### F10 — §4B Reviewer disagrees with §4A Self-Review in ways the writer dismisses

Symptom: Reviewer marks F-N as BLOCKING; writer dismisses with hand-wavy justification ("it's fine").

Recovery:

1. The writer's dismissal must be specific (cite the rule from `LICENSE-POLICY.md` / `Editor-Clone-Architecture.md` that backs the dismissal).
2. If neither writer nor reviewer can defend their position concretely, escalate to a human reviewer.
3. Persistent dismissals from the same writer across multiple slices are a process smell — audit.

### F11 — §4B Reviewer never spawned (writer continued in same session past §4A)

Symptom: PR description contains §4A but no §4B; or §4B looks suspiciously like §4A continuation prose.

Recovery: Reject the PR with "READY FOR §4B" stamp. Writer must explicitly spawn a fresh context per §4B.2.

---

<a id="section-10"></a>

## §10 Definitions

- **Slice**: one PR's worth of work; usually 1-3 days of AI-assisted effort
- **Phase**: a logical grouping of slices that share an architectural foundation; usually 4-12 slices
- **Walking Skeleton**: Phase 0; a minimum end-to-end product touching every architectural layer
- **Vertical Slice**: a slice that adds one feature end-to-end (Schema → Conversion → Command → UI → Tests → Demo)
- **Spec**: a Functional Spec markdown file at `specs/phase-{N}/{slice}.md`, the clean-room artifact between Reader and Writer
- **Gate**: a CI check that must pass for the PR to merge
- **Compliance Preamble**: the canonical text in §5.1, embedded at the top of every slice prompt
- **Goldening**: the act of updating a test's expected output (fixture or screenshot) after intentional behavior change; always requires human review
