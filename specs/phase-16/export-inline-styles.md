# P16-S04 — Export with Inline Styles (for email)

Status: implemented in `@editor-clone/export-word`.

## Scope

- Adds `packages/export-word/src/inline-styles/**` as a generic HTML/CSS helper.
- Exports `inlineStyles()` and related parser/specificity types from `@editor-clone/export-word`.
- Wires inline-style application into `ExportWordCommand` via `exportWord.inlineStyles` config and per-call `execute('exportWord', { inlineStyles })` options.
- Allows per-call `inlineStyles: false` to bypass a configured inlining profile.

## Behavior

`inlineStyles(html, options)`:

- reads embedded `<style>` elements by default;
- removes `<style>` elements after inlining by default;
- accepts additional stylesheet strings or `{ css, id }` objects;
- applies grouped selectors, CSS declarations, selector specificity, source order, and `!important`;
- preserves existing inline styles by default unless an incoming declaration wins the cascade;
- can flatten nested `@media`, `@supports`, and `@container` rules when `inlineConditionalRules` is true;
- returns either an HTML fragment or full document serialization matching the input shape.

## Example

```ts
const html = inlineStyles('<style>.lead{color:red}</style><p class="lead">Hello</p>');
// <p class="lead" style="color: red;">Hello</p>
```

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used. The helper is a local clean-room CSS cascade implementation built against project-owned tests.
