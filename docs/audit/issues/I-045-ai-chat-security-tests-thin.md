<!-- SPDX-License-Identifier: MIT -->

# I-045 · `@editor-clone/ai-chat`: prompt assembly and streaming UI under-tested (7 tests / 1,364 LOC)

|               |                                                     |
| ------------- | --------------------------------------------------- |
| Severity      | 🟧 medium (security-adjacent insert + prompt paths) |
| Status        | open                                                |
| Discovered by | `docs/audit/per-package/ai.md`                      |
| Affects       | `@editor-clone/ai-chat`                                |
| Linked spec   | _none yet_                                          |

## Observation

`packages/ai-chat/` ships **1,364 LOC** across 19 files and **7 unit tests** (`ai-chat.test.ts`). Coverage includes:

- Multi-turn streaming with mock provider
- Insert command
- Shortcut command
- `responseTextToSafeHtml` escaping (happy path)
- Component factory registration

**Under-tested surfaces:**

| Surface                                  | Risk                                 | Current test coverage                                                     |
| ---------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| `buildEditorContext()` / prompt assembly | Sends full document HTML to provider | Asserted once in send test (contains `<p>Hello world</p>`)                |
| `insertAssistantTextAtSelection()`       | XSS if escape bypassed               | No test with `<script>`, event handlers, or nested HTML in model response |
| Streaming failure / abort mid-response   | UX + partial insert state            | Not tested                                                                |
| Shortcut template expansion              | Prompt injection via shortcut config | Not tested                                                                |
| Large document in prompt                 | Memory / provider errors             | Not tested                                                                |

For comparison, `@editor-clone/ai-core` (859 LOC, 6 tests) covers stream parsers, HTTP errors, and rate-limit hooks more exhaustively relative to its scope.

## Why it matters

`ai-chat` is the only AI package with explicit **output sanitization** (`escapeHtml` in `safeinsert.ts`). That code path is security-relevant — regressions would allow assistant-generated markup to become live HTML on insert. Prompt assembly sends untrusted document content to external providers; while injection defense is architectural (I-046), tests should at least lock in insert sanitization behavior.

## Audit-side suggestions

1. **`safeinsert.test.ts`** — table-drive `responseTextToSafeHtml` and `insertAssistantTextAtSelection` with XSS payloads (`<img onerror=…>`, `<script>`, mixed newlines).
2. **Prompt snapshot tests** — assert structure of messages sent to provider (system/user/assistant ordering) without calling real LLM.
3. **Abort test** — `AbortSignal` during streaming; assert session state and no partial orphan markers.
4. **Shortcut hostile template** — custom shortcut whose template includes delimiter-breaking strings; assert prompt shape stable.

## Out of scope

- Prompt-injection policy implementation — I-046.
- Replacing custom sidebar with `@editor-clone/ui` Dialog — I-002 cluster.

## Promotion path

Test-only PR with high ROI. Natural follow-up to any P17 ai-chat feature work.
