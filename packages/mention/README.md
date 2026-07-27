# @editor-clone/mention

Clean-room mention feature for Editor Clone.

- `MentionEditing` registers an inline `mention` model object and an async `@` / `#` feed trigger.
- `MentionSuggestionsView` renders feed results with safe `textContent` only.
- `MentionCollaboration` lives under `src/collab/**` and bridges inserted user mentions into the comments package: it creates a comment-thread anchor around the mention and calls the integrator `onNotify` hook.

No the reference editor vendor source, generated bundles, or docs were inspected while implementing this package.
