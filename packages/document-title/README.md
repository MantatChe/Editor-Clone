# @editor-clone/document-title

P12-S03 clean-room document-title metadata for the Editor Clone editor.

- exposes observable `title` state through the `DocumentTitleEditing` plugin
- provides a `documentTitle` command and toolbar input
- synchronizes `<head><title>` when full-page HTML data is in use
- can infer a title from the first heading while no manual title is set
