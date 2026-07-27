# @editor-clone/ai-quick-actions

Selection-scoped AI quick actions for P17-S02. The package depends on `@editor-clone/ai-core` and accepts an integrator-provided `AiProvider`; it does not ship provider SDKs, API keys, or fixed vendor endpoints.

```ts
ClassicEditor.create(element, {
  plugins: [Paragraph, AiQuickActions],
  toolbar: { items: ['aiQuickActions'] },
  aiQuickActions: {
    provider,
    defaultLanguage: 'English',
  },
});
```

Built-in actions:

- Simplify
- Shorten
- Expand
- Fix grammar
- Translate

When a non-collapsed selection exists, the UI exposes a selection-anchored balloon. Running an action streams chunks from the configured provider into the selected range, keeps an editing-only preview marker over the replacement text, and renders an inline diff preview comparing the original selection with the streamed replacement.
