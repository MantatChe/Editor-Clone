# @editor-clone/math

Clean-room TeX formula feature for the editor.

- Adds inline `mathInline` and block `mathBlock` model elements.
- Stores canonical TeX source in the `mathSource` attribute.
- Renders editing/data previews through KaTeX with `trust: false`.
- Keeps invalid TeX recoverable by rendering an error state instead of dropping source.
- Provides the `math` command and toolbar component for source editing.
- Integrates with Markdown GFM `$...$` and `$$...$$` round-tripping.
