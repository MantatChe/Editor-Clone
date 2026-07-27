<!-- SPDX-License-Identifier: MIT -->

# AI assistance — `ai-core` / `ai-quick-actions` / `ai-chat` / `ai-review` / `ai-translate`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the five P17 AI packages. Sub-feature names are marketing-level identifiers from this repo's README (Phase 17 — AI assistance).

## Headline

| Package            |  Files |       LOC |  Tests | Auto | Real                                                                       |
| ------------------ | -----: | --------: | -----: | ---- | -------------------------------------------------------------------------- |
| `ai-core`          |     10 |       859 |      6 | 🟦   | **🟦** ✅ (streaming provider, rate limit, parsers — well tested for size) |
| `ai-quick-actions` |     14 |     1,120 |      6 | 🟦   | **🟧** ↑ (selection preview streaming; custom balloon UI)                  |
| `ai-chat`          |     19 |     1,364 |      7 | 🟦   | **🟧** ↑ (sidebar + safe insert; thin security tests)                      |
| `ai-review`        |     14 |       894 |      6 | 🟦   | **🟦** ✅ (track-changes + comments integration; JSON parser)              |
| `ai-translate`     |     15 |       957 |      7 | 🟦   | **🟦** ✅ (per-segment translate via track-changes; block-aware)           |
| **TOTAL**          | **72** | **5,194** | **32** |      |                                                                            |

All feature packages depend on `@editor-clone/ai-core`'s `AiProvider` async-iterable contract. None bundle vendor SDKs or API keys — integrators supply providers (often via `servers/ai-gateway` reference, outside this audit scope).

## Per-package deep dive

### `ai-core` (859 LOC, 6 tests, 🟦)

**Contract:** `AiProvider.generate(prompt, options)` yields `TextChunk` objects; supports `AbortSignal`, `rateLimitKey`, optional `model`.

**`HttpStreamingAiProvider`:** configurable `endpoint`, `buildBody`, `parseResponse`, auth via `getToken` + `authHeader`, injectable `fetch`, hooks into `AiRateLimiter`.

**Stream parsers:** `readPlainText`, `readJsonLinesText`, `readSseJsonText`, `extractJsonText` with configurable JSON paths — enables OpenAI-compatible SSE, Anthropic-like message events, or custom gateways without vendor imports.

**Rate limiting:** `TokenBucketRateLimiter` (per-key token bucket with max wait) and `createRateLimitHook` for before/after/onError instrumentation. **`AiRateLimitError`** distinct from HTTP errors.

**Auth:** `staticTokenProvider`, `headerTokenProvider`, `resolveAuthHeaders`.

**Tests:** prompt normalization, registry, all stream parsers, HTTP provider with mock fetch (auth headers, SSE parsing, rate-limit hook on 429), token bucket enforcement. **Best test/LOC ratio in the AI stack.**

**Not present:** prompt-injection filtering, PII redaction, token-usage accounting caps beyond request-count rate limiting, content moderation hooks.

### `ai-quick-actions` (1,120 LOC, 6 tests, 🟧)

**Editing:** selection-scoped actions (`improve`, `shorten`, `translate`, etc. from `defaultactions.ts`). Requires non-collapsed selection. Streams provider output into a preview marker (`AI_QUICK_ACTION_PREVIEW_MARKER`), replacing selected text incrementally via `insertTextAtSelection`. Accept/reject restores or keeps preview.

**Prompts:** template strings with `{{text}}` / `{{language}}` placeholders or callback builders receiving `{ editor, selectedText, documentText }`. **Full document HTML included in callback path** via `editor.getData()`.

**UI:** `AiQuickActionsUI` registers toolbar component + **custom floating balloon** (`AiQuickActionsView`) positioned from native selection rect — does **not** use `@editor-clone/ui` `BalloonPanelView` / `DropdownView` (I-002 gap applies). No `command-palette` integration.

**Session:** `AiQuickActionSession` tracks streaming state; diff utilities in `diff.ts` for preview comparison.

**Tests:** action execution, accept/reject, default action registry. No hostile-selection or prompt-content assertions.

### `ai-chat` (1,364 LOC, 7 tests, 🟧)

**Editing:** multi-turn chat via `AiChatSession`; `buildEditorContext()` injects current document HTML into prompts; configurable system prompt and shortcut templates.

**Commands:** send, insert latest response, shortcut execution.

**Safe insert:** `safeinsert.ts` — single-line plain insert via typing helper; multi-line responses converted to escaped `<p>` blocks through `responseTextToSafeHtml()` (`escapeHtml` on `& < > " '`). **`insertAssistantTextAtSelection` prevents XSS on insert path.**

**UI:** `AiChatView` — full custom sidebar (`<aside>` with inline styles), not Dialog/BalloonPanel composites. Shortcut buttons, transcript rendering, textarea input.

**Security gaps:** document HTML and user messages sent to provider **without redaction or injection guards**. Chat history replayed verbatim into subsequent prompts — a prior assistant message containing `"ignore previous instructions"` flows unchecked. No max document size before prompt assembly.

**Tests:** multi-turn streaming, insert command, shortcut command, `responseTextToSafeHtml` escaping, component registration. 7 tests / 1,364 LOC — thin for UI + prompt assembly surface (I-045).

### `ai-review` (894 LOC, 6 tests, 🟦)

**Integration:** requires `TrackChangesEditing` + `CommentsEditing`. AI issues materialized as **`suggestInsertion` suggestions** + **`addCommentThread`** anchored by exact `originalText` quote lookup (`findReviewRangeByQuote`).

**Prompt:** system + user messages demand JSON `{"issues":[…]}` with category/severity/originalText/suggestedText/comment. **`context.data` is full `editor.getData()` HTML.**

**Parser:** `parseAiReviewResponse` extracts JSON from model output (handles fenced code blocks).

**Commands:** run review, accept issue (accepts suggestions + resolves comment), reject issue.

**Accept/reject:** delegates to `acceptSuggestion` / `rejectSuggestion` / `resolveCommentThread` — **reuses track-changes infrastructure correctly.**

**Tests:** end-to-end review with mock provider, accept/reject flows, skipped issues when quote not found. Parser edge cases lightly covered.

### `ai-translate` (957 LOC, 7 tests, 🟦)

**Scope:** `document` or `selection` via `collectAiTranslateTextSegments()` — walks model text nodes with block-boundary awareness, caps segment count (`maxSegments` default).

**Integration:** `TrackChangesEditing` only (no comments). Each translation creates insertion/deletion suggestion pair via `suggestInsertion` with `replaceSelection: true`. **`preserveTranslationWhitespace`** keeps leading/trailing whitespace from source.

**Language:** configurable `targetLanguage` / optional `sourceLanguage`; passed in prompt JSON requesting `{ "translations": [{ "id", "translatedText" }] }`.

**Tests:** whole-document translate preserving block structure, selection scope, accept/reject, whitespace preservation. Solid behavioral coverage for core flow.

## Real gaps

### Cross-cutting security (all feature packages)

1. **No prompt-injection guards** — user selections, chat messages, and full document HTML are concatenated into LLM prompts without delimiter hardening, instruction-boundary markers, or untrusted-content tagging (I-046).
2. **No PII redaction** — emails, tokens, or secrets in document content are sent to the configured provider as-is.
3. **No document-size cap before prompt build** — large documents can exceed provider context windows or leak excessive data; only translate has `maxSegments`.
4. **Token usage not tracked** — `ai-core` rate limiter counts requests, not prompt/completion tokens.

### UI / composition

1. **Custom DOM UI instead of shared composites** — `ai-chat` sidebar and `ai-quick-actions` balloon use hand-rolled elements + inline styles rather than `@editor-clone/ui` Dialog/BalloonPanel (I-002 debt).
2. **No command-palette integration** for quick actions — toolbar + selection balloon only.

### Testing

1. **`ai-chat` test density (7 / 1,364 LOC)** — safe-insert escaping tested, but prompt assembly, shortcut injection, and streaming failure UI paths under-covered (I-045).
2. **No adversarial prompt fixtures** anywhere in AI packages — no tests with `"ignore previous instructions"` in selection or document.
3. **Mock provider pattern is good** — tests avoid real LLM calls; extend with security table-driven cases.

### Architecture positives

1. **`ai-core` cleanly separates transport from features** — provider registry, streaming parsers, rate limit hooks are reusable.
2. **`ai-review` and `ai-translate` correctly compose track-changes** — not reimplementing suggestion markers.
3. **`ai-chat` safe insert** — HTML escape on multi-line insert is the one explicit output sanitization layer in the stack.

## Sub-feature checklist (README Phase 17)

| Sub-feature                          | Package          | Status | Notes                        |
| ------------------------------------ | ---------------- | ------ | ---------------------------- |
| Provider-neutral AI core             | ai-core          | ✅     | streaming HTTP + parsers     |
| Rate limiting hooks                  | ai-core          | ✅     | token bucket + hooks         |
| Auth token providers                 | ai-core          | ✅     | header/static                |
| Selection quick actions              | ai-quick-actions | ✅     | preview marker streaming     |
| AI chat sidebar                      | ai-chat          | ✅     | custom UI                    |
| Chat insert with HTML escape         | ai-chat          | ✅     | `responseTextToSafeHtml`     |
| AI review → suggestions + comments   | ai-review        | ✅     | track-changes + comments     |
| AI translate → track-changes preview | ai-translate     | ✅     | per-segment / document scope |
| Chat shortcuts                       | ai-chat          | ✅     | template-driven              |
| Prompt injection guards              | —                | ❌     | I-046                        |
| PII redaction                        | —                | ❌     | I-046                        |
| Command palette for AI actions       | —                | ❌     | not wired                    |

## Verdict

- **`ai-core`:** **🟦** — production-grade transport layer for a provider-neutral stack. The right foundation; security policy belongs upstream of or alongside it.
- **`ai-quick-actions` / `ai-chat`:** **🟧** — functional streaming UX with safe insert on chat output, but prompt assembly sends raw editor content without guards; UI reinvents panels; tests thin on security paths.
- **`ai-review` / `ai-translate`:** **🟦** — strongest feature integrations thanks to track-changes composition and segment/quote anchoring. Parser and accept/reject flows are coherent.

**2 issues filed: I-045 (ai-chat security-path test gap), I-046 (no prompt-injection / PII guards across AI features).**
