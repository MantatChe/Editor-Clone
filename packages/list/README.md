# @editor-clone/list

Clean-room bulleted, numbered, and semantic definition lists.

## Definition lists

Loading `List` registers round-trip conversion for `<dl>`, `<dt>`, and `<dd>`,
plus the `definitionList` toolbar/command and the `insertDefinitionList`
command.

```ts
editor.execute('insertDefinitionList', {
	term: 'API',
	description: 'Application programming interface',
});
```

The definition-list keyboard contract includes:

- Enter at the end of a term creates a description.
- Enter at the end of a description creates the next term.
- Enter in an empty definition item exits to a paragraph.
- Backspace at an item boundary merges or unwraps the item.
- Backspace after `<br>` content inside a description deletes blank lines
  normally, even while the list feature is active.
