# P12-S01 — Text Part Language

## Scope

`@editor-clone/text-part-language` adds semantic language metadata for inline text ranges. The feature is clean-room and owns its own model attributes, conversion, command, and toolbar dropdown.

## Behavior

- Register `textPartLanguage` and `textPartDirection` attributes on `$text`.
- Provide `TextPartLanguageCommand` under the `textPartLanguage` command name.
- Apply a normalized BCP-47-style language tag to the selected text range.
- Store `dir="ltr"` or `dir="rtl"` next to the language, inferring direction from common RTL primary subtags when the caller passes `dir: 'auto'` or omits `dir`.
- Clear both attributes when the command receives `language: null` or the dropdown's Default language option.
- Round-trip as `<span lang="..." dir="...">...</span>` without emitting internal `data-editor-clone-*` fallback spans.
- Expose a native select dropdown labeled `Text language` for the developer playground and pointer QA.

## Configuration

```ts
ClassicEditor.create(element, {
  plugins: [TextPartLanguage],
  toolbar: { items: ['textPartLanguage'] },
  textPartLanguage: {
    options: [
      { language: 'en', title: 'English', dir: 'ltr' },
      { language: 'fr', title: 'French' },
      { language: 'ar', title: 'Arabic', dir: 'rtl' },
    ],
  },
});
```

If no options are configured, the package ships English, Simplified Chinese, Traditional Chinese, Spanish, French, German, Japanese, Korean, Arabic, and Hebrew presets.

## Out of scope

- Whole-document language configuration.
- Language detection or automatic translation.
- Spellcheck dictionary switching.
- Server-side accessibility auditing.

## Acceptance criteria

1. Unit tests cover schema, normalizers, upcast/downcast, command apply/update/clear, collapsed selection attributes, and dropdown wiring.
2. Developer playground loads the plugin and exposes `textPartLanguage` next to the font controls.
3. P12 browser feature matrix validates LTR dropdown apply, RTL direction inference, imported-span round-trip, and Default language clearing.
4. Typecheck, unit tests, API extractor, dependency rules, and relevant browser gates pass.
