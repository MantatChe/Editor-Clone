# P17-S05 — AI Review

Status: implemented as `@editor-clone/ai-review`.

## Scope

- Adds provider-neutral AI document review through `aiReviewRun`.
- Builds a JSON-only prompt asking for grammar, style, and clarity issues with exact `originalText` anchors.
- Parses raw or fenced JSON provider responses and normalizes issue fields.
- Locates each returned issue in the model document by exact text, with a whitespace-normalized fallback.
- Materializes replacement proposals with the existing Track Changes infrastructure:
  - replacement text is inserted as an insertion suggestion;
  - original text is marked as the paired deletion suggestion;
  - `aiReviewAccept` accepts both sides without auto-resolving conflicts, keeping the replacement and removing the original;
  - `aiReviewReject` rejects both sides, removing the replacement and keeping the original.
- Adds rationale through the existing Comments infrastructure with one comment thread per issue.
- Skips unmatched AI issues instead of creating orphaned markers.

## Provider boundary

The package accepts any `AiProvider` from `@editor-clone/ai-core`. It does not include provider SDKs, endpoints, API keys, or vendor-specific request code.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.
