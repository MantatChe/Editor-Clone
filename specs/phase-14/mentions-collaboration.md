# P14-S05 — Mentions integrate with collaboration

Clean-room scope: no the reference editor vendor source, docs, packages, or generated bundles were inspected.

Acceptance covered:

- `packages/mention/**` now exists because the P14 extension depends on the earlier P9 mention capability.
- `MentionEditing` supports async integrator feeds for `@` and `#`, contextual keyboard navigation, and insertion as a `mention` model element carrying a `mention:{ id, name, marker }` attribute.
- Mention data round-trips through `<span class="mention" data-mention-id="..." data-mention-name="..." data-mention-marker="...">`.
- `packages/mention/src/collab/**` adds `MentionCollaboration`; inserted user mentions create a comments-package thread anchored to the mention and call an integrator notification hook.
