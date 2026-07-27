# P17-S04 — AI Chat Shortcuts

Status: implemented as an additive extension to `@editor-clone/ai-chat`.

## Scope

- Adds the `aiChatShortcut` command for launching a configured chat shortcut as a normal multi-turn chat message.
- Adds default pre-chat shortcuts:
  - `outline` — create a concise outline for the current document or selected text;
  - `improveClarity` — request clarity improvements while preserving meaning and tone;
  - `translate` — translate the current document or selection to English.
- Adds `aiChat.shortcuts` for replacing the default shortcut list or disabling it with `false` / `[]`.
- Supports templated shortcut prompts with `{{content}}`, `{{data}}`, `{{selection}}`, `{{selectedText}}`, `{{shortcutId}}`, and `{{shortcutLabel}}` tokens, plus function prompts for advanced integrations.
- Displays shortcut buttons before the first chat message in the sidebar, then hides them once a conversation starts.
- Executes shortcuts through the same provider-neutral context window, streaming, session, and error-handling path as `aiChatSend`.

## Non-goals

- No provider SDKs, API keys, or model-specific prompt routing.
- No mutation of editor data when a shortcut completes; insertion remains explicit through `aiChatInsert`.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.
