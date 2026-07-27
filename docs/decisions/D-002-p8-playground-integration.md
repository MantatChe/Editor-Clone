# D-002 — Phase 8 HTML I/O playground integration

**Status:** Accepted  
**Date:** 2026-06-14  
**Slices affected:** P8-S01 … P8-S07, developer playground / pointer-QA gates

## Context

Phase 8 packages (`general-html-support`, `html-embed`, `html-comment`, `markdown-gfm`, `source-editing`, `full-page-html`) were implemented as **standalone opt-in plugins**. They were never wired into `CLASSIC_EDITOR_PLUGINS` or `DEVELOPER_PLUGINS`, so browser QA could not exercise them despite unit/fixture coverage.

Several P8 slices **conflict** if enabled together (Architecture + slice prompts):

| Pair                                                    | Conflict                     |
| ------------------------------------------------------- | ---------------------------- |
| P8-S05 Source Editing vs P8-S06 Enhanced Source Editing | Only one source UI at a time |
| P8-S04 Markdown I/O vs P7-S05 Paste Markdown            | Mutually exclusive config    |
| P8-S07 Full Page HTML vs default `HtmlDataProcessor`    | Replaces root data processor |

## Decision

1. **`ClassicEditor` default (`CLASSIC_EDITOR_PLUGINS`)** — **unchanged**. P8 remains opt-in for integrators who replace data processors or add GHS rules.
2. **`apps/playground/slices/P0-S12/`** — compose a **non-conflicting QA subset** in the playground app only (not in `@editor-clone/classic-editor`):
   - `@editor-clone/general-html-support` (GHS)
   - `@editor-clone/html-embed` — toolbar `htmlEmbed`
   - `@editor-clone/html-comment` — exercised via `setData`/`getData` gates
   - `@editor-clone/media-embed` — toolbar `insertMediaEmbed`
   - `@editor-clone/source-editing` — toolbar `sourceEditing`
   - Implemented in `playground-plugins.ts` + `playground-toolbar.ts`; `main.ts` loads `PLAYGROUND_PLUGINS` / `PLAYGROUND_TOOLBAR_ITEMS`.
3. **Explicitly excluded from developer bundle** (until a dedicated slice playground exists):
   - `markdown-gfm` (P8-S04) — conflicts with default HTML data pipeline + clipboard paste markdown
   - `full-page-html` (P8-S07) — replaces data processor
   - `EnhancedSourceEditing` (P8-S06) — conflicts with P8-S05
4. **Browser gates** — add `p7-features`, `p8-features`, `p11-features` Playwright matrices (mirroring P9/P10) and include them in `test:pointer-qa` / CI `P7/P8/P11_FEATURE_ROUNDS`.

## Rationale

- Keeps production `ClassicEditor.create()` defaults small and predictable.
- Gives Phase 7–8–11 implementations the same **developer playground + CI smoke** treatment as P9/P10 without forcing every integrator to opt into GHS/Markdown/full-page.
- Documents conflicts so agents do not “wire everything” in one bundle.

## Consequences

- `classic-editor` **`DEVELOPER_PLUGINS`** stays within `tools/dependency-rules.json`; P8/P11 plugins are composed in the playground app only.
- Playwright feature matrices use explicit per-round test generation (`repeated-matrix.ts`), not broken `describe.configure({ repeatEach })`.
- Integrators wanting Markdown I/O or full-page HTML continue to compose plugins explicitly and must respect conflict guards in config.
