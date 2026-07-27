# `@editor-clone/classic-editor`

Classic boxed editor UI with toolbar, editable surface, and optional application
menu bar.

## Menu bar

Set `menuBar: true` to render an accessible menu bar. When the
`TextPartLanguage` feature is loaded, its block-direction command contributes
**Left to right** and **Right to left** actions under **Format**, so an
integration may use direction controls without showing toolbar items:

```ts
ClassicEditor.create(element, {
  plugins: [Paragraph, TextPartLanguage],
  toolbar: { items: [] },
  menuBar: true,
});
```
