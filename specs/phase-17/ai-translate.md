# P17-S06 — AI Translate

Status: implemented as `@editor-clone/ai-translate`.

## Scope

- Adds provider-neutral AI translation through `aiTranslateRun`.
- Translates either the current non-collapsed selection or the full document:
  - default scope is `selection` when the model selection is non-collapsed;
  - otherwise the default scope is `document`;
  - callers can force `scope: 'selection'` or `scope: 'document'`.
- Builds a JSON-only prompt containing stable text segment ids, target language, optional source language, and document HTML for context.
- Parses raw or fenced JSON provider responses and normalizes translation field aliases.
- Preserves document structure by translating model text segments in place instead of asking the provider to rewrite HTML.
- Previews every changed text segment through the existing Track Changes infrastructure:
  - translated text is inserted as an insertion suggestion;
  - original text is marked as the paired deletion suggestion;
  - `aiTranslateAccept` accepts both sides without auto-resolving conflicts, keeping the translation and removing the original;
  - `aiTranslateReject` rejects both sides, removing the translation and keeping the original.
- Skips missing or unchanged translation segments instead of creating empty/noisy suggestion markers.

## Provider boundary

The package accepts any `AiProvider` from `@editor-clone/ai-core`. It does not include provider SDKs, endpoints, API keys, or vendor-specific request code.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.
