# P4-S03 — AutoLink

- SPDX-License-Identifier: MIT

## Goal

Convert URLs typed in normal text into semantic links after the user commits the URL with whitespace.

## Behavior

- Trigger: collapsed selection after a model `change:data` batch where the text before the caret ends in whitespace.
- Match the immediately preceding non-whitespace token if it is:
  - `http://…` or `https://…`;
  - `www.…`;
  - a bare domain-like token such as `example.com`.
- The trailing whitespace is not part of the link.
- Existing linked text is not re-linked.
- Inline code is not linked by the user-facing command; AutoLink only links plain text tokens discovered at the caret.

## Undo affordance

- Backspace immediately after an autolink conversion removes only the generated `linkHref` and manual decorator attributes.
- The typed URL and trailing whitespace remain in the document.
- A later caret move or edit clears the special Backspace affordance naturally because the stored conversion range no longer matches the current caret.

## Acceptance criteria

- Typing `example.com ` yields `<a href="https://example.com">example.com</a> `.
- Pressing Backspace immediately after conversion yields `example.com ` with no link.
- Browser smoke covers the real keyboard path, not only model-level insertion.
