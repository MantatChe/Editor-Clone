# @editor-clone/word-count

Clean-room P12-S02 word/character count plugin.

## What it provides

- Observable `words` and `characters` properties on the `WordCount` plugin.
- A `wordCount` UI component that can be placed in the toolbar or appended to a configured container.
- Unicode-aware segmentation through `Intl.Segmenter` with deterministic fallback logic.

```ts
ClassicEditor.create(element, {
  plugins: [Paragraph, WordCount],
  wordCount: {
    container: document.querySelector('#stats'),
    onUpdate: stats => console.log(stats.words, stats.characters),
  },
});
```

The character count tracks user-authored grapheme clusters from model text nodes. Generated structural separators used to keep word boundaries between blocks are not included in `characters`.
