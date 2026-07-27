# P18-S02 — Gap Cursor + Widget-Side Caret Landing

Status: implemented as `@editor-clone/gap-cursor`.

## Scope

- Allows collapsed model selections at root-level gap positions adjacent to block objects.
- Adds editing-only visual marker attributes to the block object before/after the current gap.
- Maps arrow-key traversal across paragraph, table, image, media embed, page-break, and adjacent object boundaries.
- Converts whole-object selections into before/after gap positions with arrow keys.
- Converts pointer clicks on the top/bottom half of root-level object widgets into before/after gap positions.
- Handles `insertText`, `insertReplacementText`, `insertParagraph`, and Enter from a gap by inserting a new paragraph at the gap instead of appending to neighbouring blocks.
- Leaves data output clean: no gap-cursor attributes serialize through data downcast.

## Non-goals

- No trailing paragraph invariant after terminal objects; that is P18-S03.
- No block drag handles or block movement; those are P18-S04/P18-S05.
- No inline widget gap cursor beyond existing object selection; this slice is root-level block ergonomics.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.
