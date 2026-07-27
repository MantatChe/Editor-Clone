# @editor-clone/rich-embed-card

Clean-room P19-S06 rich embed card package.

- Stores URL plus optional title, description, image URL, and provider text.
- Uses an integrator-supplied metadata resolver; the editor package performs no network fetches.
- Single-URL paste can create a card when metadata is available and degrades to a normal link otherwise.
- Serializes as safe fallback HTML with project data attributes and sanitized text-only metadata.
