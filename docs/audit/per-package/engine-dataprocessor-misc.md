<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/engine` — dataprocessor + debug + env

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of three small sibling submodules. Closes the engine deep-dive when paired with `engine-model.md`, `engine-model-operation.md`, `engine-controller.md`, `engine-view.md` (parallel subagent), `engine-conversion.md`.

## Headline

Combined scope: **10 files, ~990 LOC, 6 test cases** (all in `debug`/`env`; **dataprocessor has zero direct tests**). Tier verdicts:

- `dataprocessor` — **🟧** (functionally complete, security-sensitive, but **untested at unit level**)
- `debug` — **🟧 leaning 🟩** (small, instrumentation-only, but well-designed)
- `env` — **🟥** (too thin to be otherwise, but appropriate for its scope)

## Submodule 1: `dataprocessor/` (6 files, 699 LOC, 0 unit tests)

The HTML-string ↔ view-fragment bridge. The most security-sensitive layer in the engine — every untrusted byte coming into the editor passes through here.

### File inventory

| File                   | LOC | Purpose                                                                                                                              |
| ---------------------- | --: | ------------------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`             |  24 | Re-exports                                                                                                                           |
| `dataprocessor.ts`     |  32 | `DataProcessor` interface — `toView` / `toData` / `registerRawContentMatcher` / `useFillerType`                                      |
| `htmldataprocessor.ts` | 314 | `HtmlDataProcessor` — DOMPurify sanitize + DOMParser parse + tree walk to view                                                       |
| `htmlwriter.ts`        | 110 | `HtmlWriter` — view fragment → HTML string + `escapeText` / `escapeAttribute`                                                        |
| `inputlimits.ts`       | 180 | DoS protection: `maxInputBytes=1MB`, `maxHtmlNodes=20,000`, `maxTreeDepth=100`. Two-stage scan: raw HTML regex + sanitized view tree |
| `htmlcommentutils.ts`  |  39 | Span-placeholder technique to round-trip `<!-- … -->` through DOMParser; IE conditional comment stripping (`[if ...]`)               |

### Non-obvious correctness

- **Two-tier sanitization**: DOMPurify is the primary defense, then `_stripForbiddenNodes` does a second pass for incomplete DOM hosts (happy-dom). Belt and suspenders.
- **Pre-sanitize URL neutralization**: `_neutralizeForbiddenSubresourceUrls` regex strips `src/srcdoc/data/href` from `<iframe|frame|embed|object|link|base>` tags **before** DOMPurify runs. Defense-in-depth against DOMPurify config drift.
- **Wrapper-div trick**: input is wrapped in `<div data-editor-clone-wrapper>` before DOMPurify; the wrapper is unwrapped after parse. This makes happy-dom retain multiple root blocks. Citation: "audit arch M6".
- **`escapeText` includes `&nbsp;`**: `\u00A0` → `&nbsp;` so non-breaking spaces survive a round trip cleanly. `escapeAttribute` covers `&`, `"`, `<`.
- **HTML comment round-trip via span placeholders**: `encodeHtmlComments` replaces `<!-- body -->` with `<span data-editor-clone-html-comment="<urlencoded-body>">`. DOMParser preserves the span; `HtmlWriter` recognizes the placeholder and emits a real comment. IE conditional comments (`[if ...]`) are dropped during encoding.
- **`DEFAULT_ALLOWED_DATA_ATTRS`** is a hardcoded allowlist of `data-editor-clone-*` and `data-*` attributes used by feature packages (media-embed, rich-embed-card, diagrams, math, audio, code-block). Tight coupling but explicit.
- **Input limits enforce defense-in-depth twice**: raw HTML regex scan (`assertRawHtmlComplexityWithinLimits`) catches DoS attempts before the parser allocates, then sanitized view tree scan (`assertViewFragmentWithinLimits`) catches anything that bypassed regex.
- **Prototype-pollution defense on `normalizeDataInputLimits`**: rejects keys in `UNSAFE_INPUT_LIMIT_KEYS = {__proto__, constructor, prototype}`.
- **`DEFAULT_DATA_INPUT_LIMITS` is `Object.freeze`-d**: callers cannot mutate the shared default. Good hygiene.
- **DOMPurify global singleton dance**: `_getPurify` calls `DOMPurify(window)` in browser, or uses the module export directly in Node. Cached per processor instance.
- **`useFillerType: 'marked'`**: when ingested, `<br>` without `data-editor-clone-filler` gets one added. Allows the engine to distinguish "filler `<br>`" from "user-typed `<br>`" on round-trip.

### Real gaps

1. **ZERO unit tests in `tests/dataprocessor/`** — the entire submodule is untested directly. Sanitization correctness, escape correctness, input-limit enforcement, HTML comment round-trip, wrapper-div unwrap — all of it lives only in indirect coverage via `tests/controller/inputlimits.test.ts` and the high-level data round-trip tests. **Filing as candidate I-010**. The most security-sensitive layer should have the most direct tests.

   _Note (post-batch reconciliation): the parallel engine-view audit claimed I-008 and I-009 first; this issue keeps its I-010 number._

2. **`escapeText` doesn't escape `"`** — only `&`, `<`, `>`, `\u00A0`. This is correct per HTML5 (text content doesn't need `"` escape), but is worth a comment.
3. **`escapeAttribute` doesn't handle single quotes** — fine if attributes are double-quoted (which `_serializeAttributes` always does), but fragile if the serialization changes.
4. **DOMPurify default config**: no CSP-friendly mode toggle. CSP-strict hosts that need to inline-eval-disable would have to provide their own processor instance.
5. **`_stripForbiddenNodes` recurses without depth limit** — uses input-limits to bound this externally, but the recursion itself doesn't enforce a cap.
6. **Hardcoded `DEFAULT_ALLOWED_DATA_ATTRS`**: every new feature package adding a `data-*` attribute has to update this list in `engine`. Layering smell — engine knows about media-embed, rich-embed-card, diagrams, etc. by name. A registration API (`HtmlDataProcessor.allowDataAttr(prefix)`) would invert the dependency.
7. **DOMParser dependency is hard-coded** — if a host wants to use a different parser (e.g. parse5 for stricter HTML5 compliance), the only path is to swap the entire `DataProcessor` instance.
8. **`_preserveHtmlComments` is opt-in** but not in any documentation file we can find — discovery cost is high.

### Sub-feature checklist

| Sub-feature                        | Status                                         |
| ---------------------------------- | ---------------------------------------------- |
| HTML parse + sanitize              | ✅ DOMPurify + manual stripping                |
| HTML serialize                     | ✅ Custom `HtmlWriter`                         |
| Input limit enforcement            | ✅ Bytes + nodes + depth                       |
| Forbidden URL neutralization       | ✅ Pre-sanitize regex                          |
| HTML comment round-trip            | ✅ Span placeholder + IE conditional stripping |
| Raw element matcher (escape hatch) | ✅ `registerRawContentMatcher`                 |
| Filler `<br>` mode                 | ✅ `'default' \| 'marked'`                     |

## Submodule 2: `debug/` (2 files, 233 LOC, 3 test cases)

`inputprobes` — opt-in instrumentation for diagnosing input/selection bugs. Used heavily in `engine-conversion.md`'s selection sync to emit `skip-equal`, `skip-post-mutation-artifact`, etc.

### Non-obvious correctness

- **Three ways to enable**: `window.__EDITOR_CLONE_INPUT_PROBES__ = true`, `localStorage['editor-clone:input-probes'] = '1'`, or `enableInputProbes()` call. Persistence via localStorage survives reload.
- **Bounded ring buffer**: `MAX_PROBE_BUFFER = 200`. Old entries shift off so the buffer doesn't leak memory in long sessions.
- **Listener subscription pattern**: `onInputProbe(fn)` returns an unsubscribe; allows external diagnostics tools to tap the probe stream.
- **`hasOwn` on globalThis flag**: writes both to localStorage AND the global flag, so probes survive cross-realm and the global is the authoritative read path.
- **`performance.now()` if available, `Date.now()` otherwise**: high-precision timestamps when running in browser, fallback in Node test runners.
- **`describeDomNode` / `describeViewSelection`**: structured snapshot helpers that produce serializable summaries — no live node references stored, so probe entries can be inspected after the underlying DOM mutates.
- **`localStorage` access wrapped in try/catch**: private-mode browsers throw on `localStorage.getItem` access. Safely degrades to in-memory-only.

### Real gaps

1. **`console.log` is hardcoded** in `inputProbe` — no way to redirect or silence. In production diagnostics you'd want the listener path only.
2. **`MAX_PROBE_BUFFER = 200`** is not configurable — long-running diagnostic sessions might want a larger buffer.
3. **`seq` is a monotone global counter** — doesn't reset on `clearInputProbes()` per current code, but actually it does (`seq = 0` in `clearInputProbes`). Worth a test asserting this.
4. **No "save buffer as JSON" export helper** — debugging users have to manually `JSON.stringify(getInputProbeBuffer())`.

## Submodule 3: `env/` (2 files, 58 LOC, 3 test cases)

Browser engine and capability detection. The minimum needed by `view/observer` for cross-browser branching.

### Non-obvious correctness

- **UA-based engine detection** (`blink` / `webkit` / `gecko` / `unknown`) — the only place UA sniffing is allowed; everything else in the codebase uses feature detection.
- **`supportsInputTargetRanges`**: cleanly probes `InputEvent.prototype.getTargetRanges`. This is the API that drives most of `typing` and `engine-conversion`'s selection sync — capability matters because Safari historically lagged.
- **Comment explicitly states preference**: "Prefer feature detection over UA sniffing so the same code path works across Chromium, Safari/WebKit, Firefox/Gecko, and embedded WebViews."

### Real gaps

1. **`getBrowserEngine` mixes UA sniffing and feature detection** — the module comment says "prefer feature detection" but the engine identity itself is UA-based. Worth a note explaining the distinction (feature detect = preferred for capability gating; UA = only for "we have a known bug in Engine X" workarounds).
2. **No mobile / WebView distinction** — `gecko on iOS` (which is actually `webkit` under the hood) isn't a real case, but `Chromium on Android WebView` has known differences from desktop Chromium. Currently both report as `blink`.
3. **No version detection** — for cases where a workaround targets "Safari < 17" or "Chrome < 100", you can't distinguish.

## Combined verdict

- `dataprocessor` — **🟧**, with one significant followup (I-010, zero direct tests). Cleanly engineered defensive code; the lack of tests is striking given the security surface.
- `debug` — **🟧 leaning 🟩**, small but solid. The probe instrumentation is genuinely useful for diagnosing selection-sync regressions (see `engine-conversion.md`).
- `env` — **🟥** by metric, but appropriate. 58 LOC for what's essentially a feature-detection lookup is the right size.

Candidate new issue surfaced: **I-010 dataprocessor unit-test coverage**. Combined with I-011 (Conversion class split) and I-012 (engine knows feature-package element names) from the conversion audit, that's 3 new issues queued for filing now that the parallel `engine-view` subagent has completed (it claimed I-008 and I-009 for mutation drift + mobile observer wiring).
