<!-- SPDX-License-Identifier: MIT -->

# I-030 · `@editor-clone/mention`: contextual suggestions popup uses fixed viewport coordinates

|               |                                                   |
| ------------- | ------------------------------------------------- |
| Severity      | 🟧 medium (UX defect — popup detached from caret) |
| Status        | open                                              |
| Discovered by | `docs/audit/per-package/productivity.md`          |
| Affects       | `@editor-clone/mention`                              |
| Linked spec   | _none yet_                                        |

## Observation

`MentionEditing._openContextual` (`mentionediting.ts:269-282`) creates the suggestions host with inline styles:

```ts
Object.assign(host.style, {
  position: 'fixed',
  top: '3rem',
  left: '3rem',
  // ...
});
```

The popup is appended to `document.body` and **never repositioned** when the caret moves, the page scrolls, or the editor is not at the viewport origin.

In the same monorepo, `EmojiEditing._positionContextual` (`emojiediting.ts:167-185`) reads `window.getSelection().getRangeAt(0).getBoundingClientRect()` and places the host below the caret with a 6px gap, falling back to `(20px, 20px)` when no rect is available.

## Why it matters

Users typing `@` mid-document see the mention list in the upper-left corner of the viewport instead of adjacent to the trigger. On long pages, scrolled editors, or split layouts, the popup can appear completely disconnected from the insertion point — a visible regression compared to the emoji colon picker in the same codebase.

No test asserts popup placement relative to the editable or selection.

## Audit-side suggestions

1. Reuse the emoji positioning approach (selection rect → `getBoundingClientRect`) or migrate both to `@editor-clone/ui` `BalloonPanelView` once I-002 lands.
2. Reposition on `change:data` while the session is open (caret may move while query grows).
3. Add a browser test: type `@ab` in a paragraph scrolled below the fold; assert popup `getBoundingClientRect().top` is near the caret rect.

## Out of scope

- Migrating all contextual panels to shared UI primitives (I-002 umbrella).
- IME composition-specific mention behavior (no repro filed yet).

## Promotion path

Small fix in `mentionediting.ts` — extract shared `positionContextualPanel(host, editor)` helper (pairs naturally with I-028). Single PR.
