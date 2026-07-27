# `@editor-clone/typing`

Translates browser input events into editor model operations.

## Format-only input mode

Use `typing.inputMode: 'formatOnly'` when users may select content and apply
formatting commands, but must not directly insert or delete text:

```ts
ClassicEditor.create(element, {
  typing: {
    inputMode: 'formatOnly',
  },
});
```

Unlike read-only mode, format-only mode leaves formatting commands enabled.
It blocks direct keyboard, `beforeinput`, fallback input, and IME composition
mutations handled by the typing pipeline. Applications should separately
restrict non-typing mutation sources (for example custom upload commands) when
their policy requires it.
