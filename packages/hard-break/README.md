# @editor-clone/hard-break

Inline hard line break support for the clean-room editor. It registers a `hardBreak` model inline object, round-trips it as `<br>`, and maps Shift+Enter / `beforeinput:insertLineBreak` to the `insertHardBreak` command.
