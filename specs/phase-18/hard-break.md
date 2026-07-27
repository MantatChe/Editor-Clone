# P18-S01 — Hard Break + Soft Line Break

Status: implemented as `@editor-clone/hard-break`.

## Scope

- Registers an inline object model element named `hardBreak`.
- Upcasts and data-downcasts hard breaks as semantic `<br>` elements.
- Adds `insertHardBreak` for collapsed or non-collapsed inline selections.
- Maps `Shift+Enter` and `beforeinput: insertLineBreak` to hard-break insertion.
- Leaves normal Enter paragraph splitting in `@editor-clone/enter` unchanged.
- Keeps code-block line-break semantics by inserting literal `\n` text inside `codeBlock` instead of `hardBreak` objects.
- Round-trips through HTML paste, undo/redo, and Markdown I/O when `@editor-clone/markdown-gfm` is loaded.
- Ignores IME composition keydown/beforeinput so composition commits remain owned by the typing/composition pipeline.

## Non-goals

- No visual invisible-character overlays; that is P18-S08.
- No gap-cursor landing around block widgets; that is P18-S02.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.
