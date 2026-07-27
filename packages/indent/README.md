# @editor-clone/indent

Clean-room block indentation feature for the Editor Clone editor.

- Model attribute: `indent` on paragraphs and headings.
- Data/editing downcast: `style="margin-left:..."`.
- Commands: `indent`, `outdent`.

## Editable-edge protection

By default, Increase indent is constrained by the current editable width. Each
selected block is evaluated independently, and command state refreshes when the
selection or editable width changes:

```ts
{
	indent: {
		offset: 40,
		max: 10,
		constrainToEditable: true,
		minimumContentWidth: 80
	}
}
```

The effective maximum is the smaller of `max` and the number of indent steps
that still leaves `minimumContentWidth` pixels visible. Set
`constrainToEditable: false` only when the host intentionally permits content
to be pushed beyond the editable edge.
