# LICENSE POLICY — Editor Clone Project

**Version**: 1.0.0
**Last updated**: 2026-06-05
**Status**: Binding constitution. Supersedes any conflicting instruction in any other document, including AI prompts.

---

## 0. TL;DR (1 page)

This project is a **clean-room rewrite** of a rich-text editor that is functionally compatible with reference rich-text editor. The project itself is released under the **MIT License** with the explicit goal of allowing closed-source commercial use by anyone, including ourselves and our customers.

To preserve that goal, this document enumerates the **hard rules** that everyone (human contributors, AI agents, and CI pipelines) must follow:

1. **NO copyleft contamination.** The project must not contain, link to, or transitively pull in any code licensed under GPL, AGPL, LGPL, SSPL, BUSL, MPL, EUPL, CC-BY-SA, or CC-BY-NC.
2. **NO reference rich-text editor source code, ever.** Even though reference rich-text editor is dual-licensed (GPL 2+ / Commercial), we have not purchased the commercial license, so the GPL terms govern any reading or reuse. We treat its source as **off-limits**.
3. **YES to reference rich-text editor public documentation**, but only as a _conceptual_ and _behavioral_ reference — never copying code snippets from the docs.
4. **All new dependencies must appear in `ALLOWED-DEPENDENCIES` (Section 4) before they can be installed.** CI rejects PRs that introduce unlisted dependencies.
5. **AI agents are bound by the same rules.** Every slice prompt embeds a "compliance preamble" that forbids reproducing GPL code from training data.
6. **CI has two compliance gates**: a license scanner (Section 6.1) and a token-similarity scanner against ReferenceEditor source (Section 6.2).
7. **If unsure, ask the project legal owner before introducing the dependency or borrowing the snippet.** When in doubt, re-derive from first principles.

---

## 1. Project Self-License

- **License**: MIT (SPDX: `MIT`)
- **Copyright holder**: To be set per contributor agreement; default to the project organization
- **NOTICE file**: Required at repo root, listing all third-party MIT/BSD/Apache-2.0/ISC dependencies and their copyright lines (per the requirements of each license)

### Why MIT and not Apache 2.0?

| Concern                    | MIT     | Apache 2.0                                  |
| -------------------------- | ------- | ------------------------------------------- |
| Commercial use             | Allowed | Allowed                                     |
| Closed-source distribution | Allowed | Allowed                                     |
| Explicit patent grant      | No      | Yes                                         |
| Notice file complexity     | Minimal | Slightly more verbose                       |
| Compatibility with GPL v2  | Yes     | No (Apache 2.0 is incompatible with GPL v2) |
| Compatibility with GPL v3  | Yes     | Yes                                         |

**Decision**: MIT. Patent grant is a nice-to-have but for an editor we are not introducing novel patentable algorithms. MIT's GPL v2 compatibility is irrelevant to us (we don't ship to GPL projects) but the minimal notice burden is a real productivity win.

> If, later, the project becomes a target of patent trolling, we can re-license forward to Apache 2.0 without contributor objection (MIT → Apache 2.0 is a permitted re-license direction).

---

## 2. The Three Classes of Information Sources

Every piece of information that enters this codebase (prose, source code, design ideas, snippet from a blog) must be classified before use:

### Class A — Public concepts, specifications, and prose documentation

**Permitted use**: free reference; cite in commit messages and docs.

| Source                                                                                                                                            | Why Class A                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| W3C / WHATWG specifications (DOM, contenteditable, Clipboard API, Selection API, Input Events, Composition Events, Pointer Events)                | Public open standards                                                                                                           |
| Unicode Standard chapters (Bidi, Segmentation, Normalization)                                                                                     | Public open standard                                                                                                            |
| ECMA-262, ECMA-402                                                                                                                                | Public open standard                                                                                                            |
| **reference rich-text editor official documentation** at `https://reference-editor.com/docs/` (prose chapters, API reference NAMES and SIGNATURES, architecture diagrams) | The website is intended to be read; we only consume the prose and conceptual diagrams, NEVER source code that may appear inline |
| ProseMirror Guide at `https://prosemirror.net/docs/guide/` (prose only, not the reference implementation source)                                  | Public docs; we only consume concepts                                                                                           |
| Lexical docs at `https://lexical.dev/docs/` (prose only)                                                                                          | Public docs; we only consume concepts                                                                                           |
| Slate, TipTap, Quill prose documentation                                                                                                          | Public docs; concepts only                                                                                                      |
| Yjs and CRDT/OT academic papers                                                                                                                   | Public research                                                                                                                 |
| Conference talks, blog posts by editor authors                                                                                                    | Public knowledge                                                                                                                |

**Key restriction on Class A**: when reading these sources we extract _concepts_, _terminology_, and _behavioral requirements_. We do **not** copy code snippets, even short ones, even with attribution. If a snippet appears inline in the docs, we close the page and re-derive.

### Class B — Permissively licensed open source (MIT, BSD-2/3, Apache-2.0, ISC, 0BSD, CC0, Unlicense, Python-2.0)

**Permitted use**: read source, learn from implementation patterns, and import as a dependency **only if listed in `ALLOWED-DEPENDENCIES` (Section 4)**.

| Aspect                  | Rule                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| Reading source code     | Permitted                                                                                                |
| Copying snippets        | Permitted with attribution in `NOTICE` and with a comment `// Adapted from <project> (<license>), <url>` |
| Importing as dependency | Permitted only if pre-approved in the whitelist                                                          |
| Transitive deps         | Each transitive dep must also be Class B; CI enforces                                                    |

**Architectural caution**: even though `prosemirror-*` and `lexical` are MIT-licensed and therefore Class B, this project's _engineering doctrine_ is to **build the editing engine from scratch**, so they are excluded from the dependency whitelist. Class B status does not automatically grant whitelist entry — whitelist is a stricter, curated list.

### Class C — Copyleft, source-available-but-restrictive, or non-commercial licenses

**Permitted use**: NONE. No reading of source, no copying, no importing, no AI prompting with snippets from these sources.

| License                                                                                                                      | Why excluded                                                             |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| GPL-2.0, GPL-2.0-or-later, GPL-3.0, GPL-3.0-or-later                                                                         | Strong copyleft; would force our entire product to be GPL'd              |
| AGPL-3.0                                                                                                                     | Network-use copyleft; worst-case for SaaS deployments                    |
| LGPL-2.1, LGPL-3.0                                                                                                           | Linking restrictions ambiguous in a bundled JS context; safer to exclude |
| SSPL-1.0 (MongoDB-style)                                                                                                     | Discriminates against SaaS providers                                     |
| BUSL-1.1 (Business Source License)                                                                                           | Time-limited commercial restrictions, ambiguous future                   |
| MPL-2.0                                                                                                                      | File-level copyleft; complicates derivative work tracking                |
| EUPL-1.1, EUPL-1.2                                                                                                           | Copyleft variant aligned with GPL                                        |
| CC-BY-SA, CC-BY-NC, CC-BY-ND                                                                                                 | Share-alike or non-commercial restrictions                               |
| All "source-available but not OSI-approved" licenses (Commons Clause, Confluent Community License, Elastic License v2, etc.) | Restricts commercial use cases we want to preserve                       |
| Proprietary, commercial-only, or no license at all                                                                           | Cannot redistribute                                                      |

#### Class C, Special Case: reference rich-text editor

reference rich-text editor (the upstream project this clone targets) is **dual-licensed**:

- GPL 2+ (the open-source half)
- Commercial license (sold by the upstream vendor)

Because **we have NOT purchased the commercial license**, every interaction with the reference rich-text editor codebase is governed by GPL 2+. Therefore, the entire `https://github.com/reference-editor/reference-editor` repository and every `@reference-editor/*` npm package is **Class C** for our purposes.

**Concrete prohibitions for the reference rich-text editor codebase**:

- Do NOT clone, fork, browse, or download the repository for any purpose related to this project.
- Do NOT install any `@reference-editor/*` npm package, even as a devDependency.
- Do NOT view ReferenceEditor source in your editor while writing this project's code.
- Do NOT paste ReferenceEditor source into an AI assistant's prompt or context window.
- Do NOT use a ReferenceEditor source dump as fine-tuning data for any model used by this project.
- Do NOT screenshot ReferenceEditor source and then transcribe it.
- Do NOT use static analysis output (call graphs, dependency graphs) derived from ReferenceEditor source.

**Permitted reference rich-text editor interactions** (Class A, public documentation only):

- Reading prose at `https://reference-editor.com/docs/reference-editor/latest/` (architecture, feature behavior, conceptual diagrams)
- Reading API reference NAMES and SIGNATURES at `https://reference-editor.com/docs/reference-editor/latest/api/` — but NOT the embedded source links
- Running a publicly hosted demo to observe behavior (we are users, not source readers)
- Reading their public-facing blog and Medium posts
- Reading their CHANGELOG to understand feature timelines

When in doubt, treat any artifact under `github.com/reference-editor` as untouchable.

---

## 3. Clean-Room Workflow

Clean-room reimplementation is the legal best-practice when reproducing a system whose original implementation is under a license we cannot accept. The doctrine creates a documented, unbroken chain of evidence that we did not derive our code from theirs.

### 3.1 Single-direction information flow

```
                    PUBLIC DOCUMENTATION (Class A only)
                                |
                                v
            +------------------------------------------+
            |  ARCHITECT / PRODUCT OWNER ("Reader")    |
            |  - May read Class A sources              |
            |  - Writes Functional Specifications      |
            |  - Specs contain ZERO source code        |
            +------------------------------------------+
                                |
                                v
                    FUNCTIONAL SPECIFICATION
                  (plain English behavior, schema
                  declarations, IO examples, edge cases)
                                |
                                v
            +------------------------------------------+
            |  IMPLEMENTER ("Writer", incl. AI agents) |
            |  - Reads ONLY the Spec                   |
            |  - NEVER reads ReferenceEditor source               |
            |  - NEVER reads any Class C source        |
            +------------------------------------------+
                                |
                                v
                       OUR CLEAN-ROOM SOURCE
```

### 3.2 Roles and access control

| Role                  | May read ReferenceEditor public docs | May read ReferenceEditor source | May write code | May review code |
| --------------------- | ------------------------- | -------------------- | -------------- | --------------- |
| Reader (Architect/PM) | YES                       | NO                   | NO             | NO              |
| Writer (Human Eng)    | NO                        | NO                   | YES            | YES             |
| Writer (AI Agent)     | NO                        | NO                   | YES            | NO              |
| Compliance Reviewer   | NO                        | NO                   | NO             | YES             |

The strictness of "Writer may not read ReferenceEditor docs" is debatable in courts but maximally defensive. In practice, we tolerate Writers reading top-level conceptual prose (e.g., "what is a Schema") but forbid reading detailed API documentation that mirrors the source.

### 3.3 Spec format

Every feature begins life as a Markdown file at `specs/<phase>/<slice>.md` with this template:

```markdown
# Spec: <Feature Name>

## Behavior

<Plain English description of what the user can do.>

## Schema additions

<Model element/attribute names and where they're allowed.>

## Conversion rules

<View → Model and Model → View transformations as input/output examples.>

## Commands

<Public command names and their effects.>

## UI surfaces

<Toolbar buttons, dropdowns, balloons.>

## Edge cases

<Selection at boundaries, undo behavior, paste, IME, etc.>

## I/O examples

### Input HTML

<sample>
### Expected Model
<sample>
### Expected output HTML
<sample>

## Out of scope

<Explicit non-goals to prevent feature creep.>

## References (Class A only)

- W3C: <url>
- ReferenceEditor public docs: <url to a prose page, NOT a source link>
```

No spec may include a code snippet from a Class C source. Compliance reviewer rejects on sight.

---

## 4. ALLOWED-DEPENDENCIES (Whitelist)

CI rejects any direct or transitive dependency not on this list. Adding a new dependency requires (a) appending here with justification, (b) verifying the license via `license-checker-rseidelsohn`, and (c) running the similarity scan in Section 6.2.

### 4.1 Runtime — Core engine

| Package            | Min version | License | Why needed                                                                  |
| ------------------ | ----------- | ------- | --------------------------------------------------------------------------- |
| `lodash-es`        | 4.17.x      | MIT     | Tree-shakeable utility functions; we use `cloneDeep`, `isEqual`, `debounce` |
| `fast-deep-equal`  | 3.x         | MIT     | Hot-path deep equality for Model comparisons                                |
| `@floating-ui/dom` | 1.x         | MIT     | Positioning for balloons, dropdowns, contextual UI                          |
| `vanilla-colorful` | 0.7.x       | MIT     | Lightweight color picker for Font Color, Highlight                          |

### 4.2 Runtime — Specific features

| Package            | Min version | License                                                                  | Used by feature(s)                               |
| ------------------ | ----------- | ------------------------------------------------------------------------ | ------------------------------------------------ |
| `marked`           | 12.x        | MIT                                                                      | Markdown Input/Output                            |
| `dompurify`        | 3.x         | Apache-2.0 (also offered under MPL-2.0; we explicitly select Apache-2.0) | Paste sanitation, HTML Embed safety              |
| `mermaid`          | 11.x        | MIT                                                                      | Diagrams in Markdown extension (optional plugin) |
| `prismjs`          | 1.x         | MIT                                                                      | Code Block syntax highlighting                   |
| `katex`            | 0.16.x      | MIT                                                                      | TeX formula rendering for the Math plugin        |
| `emoji-regex`      | 10.x        | MIT                                                                      | Emoji parsing for the Emoji feature              |
| `@emoji-mart/data` | 1.x         | MIT                                                                      | Emoji picker dataset (data-only, no UI code)     |
| `react`            | 19.x        | MIT                                                                      | Optional P21 React adapter peer/runtime boundary |
| `react-dom`        | 19.x        | MIT                                                                      | Optional P21 React example renderer              |
| `vue`              | 3.x         | MIT                                                                      | Optional P21 Vue adapter peer/runtime boundary   |

### 4.3 Collaboration (Phase 13+)

| Package                  | Min version | License | Why                         |
| ------------------------ | ----------- | ------- | --------------------------- |
| `reconnecting-websocket` | 4.x         | MIT     | Client WS with backoff      |
| `nanoid`                 | 5.x         | MIT     | Client IDs, operation IDs   |
| `fastify`                | 5.x         | MIT     | Collab server               |
| `@fastify/websocket`     | 11.x        | MIT     | WS plugin for collab server |
| `pino`                   | 9.x         | MIT     | Structured logging          |

> Note: We intentionally **do not depend on `yjs`** even though it is MIT. Our OT engine is implemented from scratch to retain full architectural control and to support Track Changes / Suggestion mode (which CRDTs handle awkwardly).

### 4.4 Document I/O (Phase 16)

| Package   | Min version | License      | Why                            |
| --------- | ----------- | ------------ | ------------------------------ |
| `docx`    | 9.x         | MIT          | Word (.docx) export            |
| `mammoth` | 1.x         | BSD-2-Clause | Word (.docx) import            |
| `pdfkit`  | 0.15.x      | MIT          | PDF export (server-side)       |
| `pdf-lib` | 1.x         | MIT          | PDF manipulation (server-side) |

> **Banned alternatives** for this category: `libreoffice-headless` (MPL/LGPL mix), `pandoc` (GPL), `puppeteer-pdf` plugins shipping Ghostscript or wkhtmltopdf (GPL).

### 4.5 Build tooling (devDependencies)

| Package                            | License      | Purpose                        |
| ---------------------------------- | ------------ | ------------------------------ |
| `typescript`                       | Apache-2.0   | Compiler                       |
| `tsx`                              | MIT          | TypeScript script runner       |
| `vite`                             | MIT          | Bundler and dev server         |
| `tsup`                             | MIT          | Library bundling (CJS/ESM/dts) |
| `turbo`                            | MIT          | Monorepo task orchestration    |
| `pnpm`                             | MIT          | Package manager                |
| `@changesets/cli`                  | MIT          | Version & changelog management |
| `@microsoft/api-extractor`         | MIT          | Public API surface locking     |
| `eslint`                           | MIT          | Linting                        |
| `@typescript-eslint/parser`        | BSD-2-Clause | TypeScript ESLint parser       |
| `@typescript-eslint/eslint-plugin` | MIT          | TypeScript ESLint rules        |
| `prettier`                         | MIT          | Formatter                      |

### 4.6 Testing (devDependencies)

| Package                       | License      | Purpose                                               |
| ----------------------------- | ------------ | ----------------------------------------------------- |
| `vitest`                      | MIT          | Unit/integration test runner                          |
| `@vitest/coverage-v8`         | MIT          | Coverage                                              |
| `playwright`                  | Apache-2.0   | E2E and visual regression                             |
| `@playwright/test`            | Apache-2.0   | Playwright test runner                                |
| `happy-dom`                   | MIT          | Lightweight DOM for unit tests                        |
| `msw`                         | MIT          | Network mocking                                       |
| `jscpd`                       | MIT          | Cross-repo similarity check (used in compliance gate) |
| `license-checker-rseidelsohn` | BSD-3-Clause | License scanning                                      |

### 4.7 Anti-additions list

These widely-used libraries are NOT on the whitelist and require an explicit policy amendment if proposed:

| Package                                                   | Why not (despite permissive license)                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `prosemirror-*`                                           | Architectural overlap with our engine; would dilute clean-room provenance                                    |
| `slate`, `lexical`, `tiptap`, `quill`, `trix`, `draft-js` | Same reason                                                                                                  |
| `angular`, `svelte`                                       | The core engine is framework-agnostic; framework adapters need separate optional packages and policy entries |
| `react`                                                   | Approved only for the P21 React adapter package/example; still banned from core engine/runtime packages      |
| `vue`                                                     | Approved only for the P21 Vue adapter package/example; still banned from core engine/runtime packages        |
| `jquery`                                                  | Not needed; introduces dead weight                                                                           |
| `moment`                                                  | Use `date-fns` or native `Intl` if dates are needed                                                          |
| `yjs`, `y-protocols`                                      | We build our own OT engine                                                                                   |
| `axios`                                                   | Use `fetch`                                                                                                  |

### 4.8 Approved transitive dependency baseline

The parser-authoritative whitelist is `docs/legal/ALLOWED-DEPENDENCIES.yaml`.
It contains both:

1. direct dependencies approved by category in Sections 4.1–4.6;
2. optional framework-adapter peer/runtime dependencies explicitly approved in Section 4.2; and
3. the current audited transitive dependency baseline (`category: transitive`), including React adapter transitives `csstype` and `scheduler` plus Vue adapter `@vue/*` transitives.

CI fails if `license-checker-rseidelsohn` resolves any public package that is
neither explicitly listed nor covered by a documented per-package override.
This intentionally prevents a new direct dependency from smuggling in an
unreviewed transitive package under a broad license-family rule.

---

## 5. BANNED-DEPENDENCIES (Blacklist)

The whitelist in Section 4 is exhaustive — anything not on it is implicitly banned. This section calls out names that are _especially_ tempting to reach for, so reviewers and AI agents can recognize them at a glance:

| Package                                                                                 | License                               | Why banned                              |
| --------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------- |
| `@reference-editor/*` (any)                                                                     | GPL-2.0+ / Commercial                 | Direct upstream; clean-room violation   |
| `tinymce`                                                                               | GPL-2.0+ / Commercial                 | Same GPL exposure                       |
| `froala-editor`                                                                         | Proprietary                           | Cannot redistribute                     |
| `@axe-core/playwright`, `axe-core`                                                      | MPL-2.0                               | File-level copyleft                     |
| `pandoc` (or any wrapper)                                                               | GPL-2.0+                              | Copyleft                                |
| `wkhtmltopdf`, `phantomjs` wrappers                                                     | GPL/LGPL mix                          | Copyleft                                |
| `libreoffice-headless`                                                                  | MPL/LGPL                              | Copyleft                                |
| `mongodb`, `redis-stack`                                                                | SSPL (Mongo) / RSAL (Redis post-2024) | Source-available, restricts SaaS        |
| `elasticsearch`                                                                         | Elastic License v2 + SSPL             | Source-available                        |
| `next.js` 13+ Server Actions middleware-only feature areas using `@vercel/*` SSPL-style | Various                               | Audit before use                        |
| Any package whose `LICENSE` file you cannot find                                        | Unknown                               | Treat as Class C until proven otherwise |

---

## 6. CI Compliance Gates

Two gates run on every PR. Both must pass. Both have a `pnpm` script alias for local pre-flight.

### 6.1 Gate 1 — License Scanner (`pnpm ci:licenses`)

Pseudocode:

```bash
#!/usr/bin/env bash
set -euo pipefail

# 1. Production dependencies
pnpm dlx license-checker-rseidelsohn \
  --production \
  --excludePrivatePackages \
  --onlyAllow "MIT;ISC;BSD-2-Clause;BSD-3-Clause;Apache-2.0;0BSD;CC0-1.0;Unlicense;Python-2.0" \
  --failOn "GPL;AGPL;LGPL;SSPL;BUSL;MPL;EUPL;CC-BY-SA;CC-BY-NC;UNLICENSED" \
  --json > .licenses.prod.json

# 2. Dev dependencies (separate, slightly relaxed, but still no copyleft)
pnpm dlx license-checker-rseidelsohn \
  --excludePrivatePackages \
  --onlyAllow "MIT;ISC;BSD-2-Clause;BSD-3-Clause;Apache-2.0;0BSD;CC0-1.0;Unlicense;Python-2.0" \
  --failOn "GPL;AGPL;LGPL;SSPL;BUSL;MPL;EUPL;CC-BY-SA;CC-BY-NC" \
  --json > .licenses.dev.json

# 3. Cross-check against ALLOWED-DEPENDENCIES.md
node tools/check-whitelist.mjs

# 4. Forbid any source string that imports @reference-editor/* or known C-class packages
banned_imports=$(rg -l "(@reference-editor/|from ['\"]reference-editor|require\(['\"]reference-editor)" packages/ apps/ || true)
if [[ -n "$banned_imports" ]]; then
  echo "ERROR: Banned imports found in:"; echo "$banned_imports"; exit 1
fi

# 5. Forbid comments suggesting ReferenceEditor origin
banned_comments=$(rg -n "(from Reference Editor|adapted from Editor|copied from reference-editor)" packages/ apps/ -i || true)
if [[ -n "$banned_comments" ]]; then
  echo "ERROR: Suspicious comments found:"; echo "$banned_comments"; exit 1
fi

echo "License gate: PASS"
```

The `tools/scripts/check-licenses.mjs` script parses `docs/legal/ALLOWED-DEPENDENCIES.yaml` and ensures every direct and transitive dependency is named there or has a documented per-package override.

### 6.2 Gate 2 — Similarity Scanner (`pnpm ci:similarity-check`)

A flat similarity threshold across the entire codebase is unworkable — standard TypeScript class declarations, `document.createElement` calls, and well-known editor patterns (documented in W3C/WHATWG specs and academic papers) are unavoidably similar across editor implementations. A 5% global threshold produces nonstop false positives on boilerplate; an unbounded threshold defeats the gate's purpose.

The gate therefore uses a **two-tier threshold** with explicit file scoping.

#### Tier A — General source code (15% threshold)

Applies to: every `*.ts` file under `packages/*/src/` and `servers/*/src/` not listed under Tier B.

Rationale: 15% gives boilerplate room to match across implementations without alarm, but flags any block where a substantial portion of logic appears to mirror a ReferenceEditor file.

#### Tier B — Core algorithm files (8% threshold; strict)

Applies to: the curated list of files where independent design is genuinely expected:

| Tier B file pattern                                       | Why strict                                                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `packages/engine/src/model/operation/transform.ts`        | OT transform matrix — derivable from academic papers, must NOT mirror any one implementation |
| `packages/engine/src/model/operation/transformhelpers.ts` | Helpers for transform — same rationale                                                       |
| `packages/engine/src/model/differ.ts`                     | Differ algorithm — well-studied, derive independently                                        |
| `packages/engine/src/model/schema.ts`                     | Schema constraint engine — our design                                                        |
| `packages/engine/src/conversion/upcastdispatcher.ts`      | Conversion control flow — our design                                                         |
| `packages/engine/src/conversion/downcastdispatcher.ts`    | Conversion control flow — our design                                                         |
| `packages/engine/src/conversion/conversionhelpers.ts`     | Fluent API — our design                                                                      |
| `packages/engine/src/dataprocessor/htmldataprocessor.ts`  | HTML I/O — our DOMParser-based approach                                                      |
| `packages/engine/src/view/domconverter.ts`                | Browser-quirk handling — our matrix                                                          |
| `packages/engine/src/view/renderer.ts`                    | Reconciler — our design                                                                      |
| `packages/paste-from-office/src/normalizers/*.ts`         | Word/Office normalization — derive from clean-room fixture corpus only                       |

The Tier B list is maintained in `docs/legal/ALLOWED-DEPENDENCIES.yaml` (key: `similarity_tier_b_patterns`). New files added to those directories inherit Tier B classification automatically when they match the pattern.

#### Excluded entirely from scanning

These never contribute to similarity calculation (filtered before jscpd runs):

- `*.d.ts`, `*.types.ts` — type-only files
- Generated files under `etc/` (api-extractor output)
- `**/tests/**` and `**/__fixtures__/**` — test data
- `tools/`, `apps/`, `servers/` — non-engine
- `packages/*/src/index.ts` IF the file is only `export * from ...` (a "barrel" file with no logic)
- Files under `packages/*/src/_internal/util-wrappers/` — thin shims around standard library (configurable)

#### Implementation (pseudocode)

```bash
#!/usr/bin/env bash
set -euo pipefail

ReferenceEditor_CORPUS_PATH="${ReferenceEditor_CORPUS_PATH:-/var/compliance/reference-editor-corpus}"

if [[ ! -d "$ReferenceEditor_CORPUS_PATH" ]]; then
  if [[ "${CI:-}" == "true" || "${EDITOR_CLONE_REQUIRE_SIMILARITY:-}" == "1" ]]; then
    echo "ERROR: ReferenceEditor corpus missing in an enforced compliance run"
    exit 1
  fi
  echo "WARNING: ReferenceEditor corpus not available; local developer skip only"
  exit 0
fi

# Tier A pass: 15% threshold, scope = general code excluding Tier B + excluded patterns
node tools/scripts/similarity-check.mjs --tier=A --threshold=15 \
  --include="packages/**/src/**/*.ts" \
  --exclude-tier-b \
  --exclude="**/*.d.ts,**/*.types.ts,**/tests/**,**/__fixtures__/**,packages/*/src/index.ts,packages/*/src/_internal/util-wrappers/**" \
  --corpus="$ReferenceEditor_CORPUS_PATH"

# Tier B pass: 8% threshold, scope = curated list from ALLOWED-DEPENDENCIES.yaml
node tools/scripts/similarity-check.mjs --tier=B --threshold=8 \
  --tier-b-only \
  --corpus="$ReferenceEditor_CORPUS_PATH"
```

> **Corpus note**: the ReferenceEditor corpus is kept on a separate compliance-only machine because storing it inside this repo would defeat the clean-room purpose. The corpus is only consulted by automated similarity scanning; humans must not browse it. Pinning the corpus to a specific commit SHA is documented in the compliance machine's runbook (out of scope for this repo).

#### Tuning guidance

If a Tier A false positive blocks a PR on legitimately-similar boilerplate:

1. First, confirm the match really is boilerplate (not novel logic).
2. Move the file pattern under `excluded` in `ALLOWED-DEPENDENCIES.yaml`'s `similarity_excluded_patterns` (requires policy amendment PR; reviewer documents why).
3. Never weaken the global Tier A threshold past 20% — at that point the gate is meaningless.

If a Tier B file legitimately needs a higher threshold (e.g., the standard "split a position by offset" helper):

1. Refactor: extract the boilerplate part to a separate file outside Tier B; keep the genuinely-novel logic in the Tier B file.
2. Only as a last resort: weaken the Tier B threshold past 10% via policy amendment PR.

### 6.3 GitHub Actions integration

```yaml
# .github/workflows/compliance.yml
name: Compliance
on: [pull_request, push]
jobs:
  licenses:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: pnpm install --frozen-lockfile
      - run: pnpm ci:licenses

  similarity:
    runs-on: [self-hosted, compliance-machine] # has the ReferenceEditor corpus mounted
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
      - run: pnpm install --frozen-lockfile
      - run: pnpm ci:similarity-check
```

---

## 7. Pull Request Template

`.github/pull_request_template.md`:

```markdown
## Summary

<what this PR does>

## Compliance Checklist (required)

- [ ] I have NOT read any code from `@reference-editor/*` or any GPL/AGPL/LGPL/SSPL/BUSL/MPL/EUPL-licensed project while writing this PR.
- [ ] I have NOT pasted any such code into an AI assistant.
- [ ] If I added new dependencies, each one is listed in `docs/legal/LICENSE-POLICY.md` Section 4 (ALLOWED-DEPENDENCIES).
- [ ] `pnpm ci:licenses` passes locally.
- [ ] `pnpm ci:similarity-check` passes on the compliance runner; local corpus-missing skips are not release evidence.
- [ ] All new files include `// SPDX-License-Identifier: MIT` at the top.

## Slice / Spec reference

- Slice ID: P{phase}-S{slice}
- Spec file: `specs/<phase>/<slice>.md`

## Test plan

- [ ] Unit tests added/updated
- [ ] Golden fixture tests added/updated
- [ ] Demo page works in `pnpm demo:slice-{id}`
- [ ] No prior slice's demo regressed
```

---

## 8. AI Prompt Compliance Preamble (canonical text)

Every slice prompt in `docs/prompts/` MUST begin with the following block, verbatim. It is reproduced here as the single source of truth:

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

5. Before claiming this slice is done, you MUST run:
   - `pnpm test --filter=@editor-clone/<package>`
   - `pnpm test:fixtures --filter=<feature>`
   - `pnpm test:regression`
   - `pnpm ci:licenses`
   - `pnpm ci:similarity-check`
   ...and report each result.

6. If the Spec is ambiguous, ask a clarifying question. Do NOT improvise based
   on what you think reference rich-text editor does — instead surface the ambiguity.

7. Every new file you create MUST start with the SPDX header:
   // SPDX-License-Identifier: MIT
```

---

## 9. Audit, Incident Response, and Policy Amendments

### 9.1 Quarterly audit

Every calendar quarter, the project's compliance reviewer performs:

1. Re-run of `pnpm ci:licenses` against the current `main` branch with refreshed scanners.
2. Re-run of `pnpm ci:similarity-check` against a freshly fetched ReferenceEditor corpus.
3. Spot review of 5 random PRs from the quarter, focusing on commit messages and `// Adapted from` annotations.
4. Review of any new transitive dependencies introduced.
5. Publication of an audit log at `docs/legal/audits/YYYY-QN.md`.

### 9.2 Incident response

If a contributor reports (or CI catches) a possible Class C contamination:

1. **Immediately revert** the offending commit on `main` (force-push if necessary, with public communication).
2. Open a private incident ticket; do not discuss specifics in public channels.
3. Identify scope: which files, which versions, how long it was present.
4. Quarantine any release that may have shipped the contaminated code; issue corrected releases.
5. Notify the project's legal contact within 24 hours.
6. Public post-mortem after legal review.

### 9.3 Policy amendments

This document is binding but not frozen. To change it:

1. Open a PR titled `policy: <summary>`.
2. The PR body MUST include a "Risk analysis" section explaining the legal implications of the change.
3. PR requires at least one approval from the project's legal contact and one from a senior engineering maintainer.
4. Bump the version number at the top of this file (semver: breaking lowers max permissiveness; minor adds clarifications; patch fixes typos).

---

## 10. Glossary

- **Clean-room**: a development methodology where the team writing the new code is provably isolated from the source code of the system being reimplemented; only behavioral specs cross the air gap.
- **Copyleft**: a license condition requiring derivative works to be released under the same license. GPL, AGPL, LGPL, MPL, SSPL, EUPL are copyleft.
- **Permissive**: a license condition that allows derivative works under any terms, including proprietary. MIT, BSD, Apache 2.0, ISC are permissive.
- **SPDX**: a standardized format for naming licenses (`MIT`, `Apache-2.0`, `GPL-2.0-or-later`, etc.). See https://spdx.org/licenses/.
- **Class A / B / C**: this document's tripartite classification of information sources (Section 2).
