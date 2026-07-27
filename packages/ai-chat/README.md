# @editor-clone/ai-chat

Provider-neutral AI chat for the clean-room Editor clone.

`AiChat` adds a sidebar component and commands for multi-turn dialogue that can see the current editor content. The package does **not** ship provider SDKs, API keys, or vendor-specific integrations. Integrators pass an `AiProvider` from `@editor-clone/ai-core` through editor configuration or command options.

## Features

- `aiChatSend` command for streaming a user message into a chat session.
- `aiChatInsert` command for inserting any assistant response, or the latest assistant response, at the current caret/selection.
- Sidebar UI component registered as `aiChat`.
- Optional `aiChat.container` auto-mount target for a persistent sidebar panel.
- Configurable `systemPrompt`.
- Context window that includes the editor data HTML and optional selected text.
- Multi-turn prompt history with streaming assistant messages.
- Configurable pre-chat shortcut buttons (`aiChat.shortcuts`) that launch templated prompts such as outline,
  clarity review, or translation requests.
- Safe text rendering in the sidebar and HTML-escaped insertion for multi-paragraph responses.

## Example

```ts
ClassicEditor.create(element, {
  plugins: [Paragraph, AiChat],
  aiChat: {
    provider,
    systemPrompt: 'You are a concise editorial assistant.',
    container: document.querySelector('#ai-sidebar'),
    contextWindow: { maxCharacters: 6000 },
    shortcuts: [
      { id: 'outline', label: 'Outline this', prompt: 'Outline {{content}}' },
      { id: 'translateFr', label: 'Translate FR', prompt: 'Translate {{selection}} to French.' },
    ],
  },
});
```

```ts
await editor.execute('aiChatSend', { message: 'Summarize this document.' });
await editor.execute('aiChatShortcut', { shortcutId: 'outline' });
editor.execute('aiChatInsert');
```

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used to build this package.
