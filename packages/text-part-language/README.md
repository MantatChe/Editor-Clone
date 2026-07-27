# @editor-clone/text-part-language

P12-S01 text part language feature for the clean-room editor.

## What it does

- Adds `textPartLanguage` and `textPartDirection` text attributes.
- Provides a `textPartLanguage` command and native select dropdown.
- Applies normalized BCP-47-style tags to selected text.
- Infers `dir="ltr"` / `dir="rtl"` and round-trips as `<span lang="..." dir="...">...</span>`.
- Clears both attributes through `editor.execute('textPartLanguage', { language: null })` or the dropdown's Default language option.

## Example

```ts
editor.execute('textPartLanguage', { language: 'fr' });
editor.execute('textPartLanguage', { language: 'ar' }); // writes dir="rtl"
editor.execute('textPartLanguage', { language: null }); // clears lang + dir
```

See `specs/phase-12/text-part-language.md` for scope and acceptance criteria.
