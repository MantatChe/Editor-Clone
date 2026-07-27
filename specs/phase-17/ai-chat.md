# P17-S03 — AI Chat

Status: implemented as `@editor-clone/ai-chat`.

## Scope

- Adds `aiChatSend` for streaming a user prompt into a multi-turn chat session.
- Adds `aiChatInsert` for inserting a selected assistant message, or the latest assistant message, at the current editor selection.
- Registers the `aiChat` sidebar component and optionally mounts it into `aiChat.container`.
- Builds provider-neutral prompt messages that include:
  - a configurable `aiChat.systemPrompt`;
  - the current editor data HTML in a bounded context window;
  - optional selected text;
  - the prior user/assistant dialogue.
- Streams assistant chunks into observable session state so the sidebar updates progressively.
- Renders all sidebar transcript text with `textContent` and escapes multiline assistant responses before HTML insertion.

## Provider boundary

The package accepts any `AiProvider` from `@editor-clone/ai-core`. It does not include provider SDKs, endpoints, API keys, or vendor-specific request code.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.
