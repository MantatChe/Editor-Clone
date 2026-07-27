# @editor-clone/invisible-characters

Editing-only invisible character overlays for Editor Clone.

The plugin registers the `invisibleCharacters` command and toolbar toggle. When
enabled it renders non-serializing overlay markers for ordinary spaces, tabs,
hard breaks, paragraph ends, and common zero-width characters. The document
model, editing text nodes, serialized data, selection offsets, and clipboard data
remain untouched.
