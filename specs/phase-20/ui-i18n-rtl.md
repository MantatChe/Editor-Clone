# P20-S05 — UI Internationalization and RTL UI Shell

## Goal

Provide a clean-room, dependency-free UI internationalization layer for editor chrome while keeping editing content language and direction independent from the UI shell.

## Scope

- Core locale normalization accepts string and object language configuration at editor creation.
- Locale options carry both UI and content language directions.
- UI package owns fixture message catalogs for English and zh-CN labels.
- ClassicEditor enriches language configuration with the UI fixture catalog automatically.
- Toolbar, floating/contextual/block toolbars, and command palette roots expose `lang`, `dir`, and diagnostic `data-editor-clone-*` language attributes.
- Editable content root exposes content `lang`/`dir` separately from UI direction.

## Acceptance criteria

1. User-facing toolbar and command-palette labels resolve through `Locale#t()` backed by a message catalog.
2. `ClassicEditor.create()` can configure `language.uiLanguage`, `language.contentLanguage`, `language.uiLanguageDirection`, and `language.contentLanguageDirection`.
3. RTL UI chrome can be rendered around LTR editing content without changing serialized data.
4. English and zh-CN fixture catalogs are covered by unit tests.
5. Browser probe covers zh-CN labels, RTL shell attributes, LTR editable attributes, and command-palette search by translated label.

## Clean-room notes

This slice uses only local project abstractions and standard BCP-47 direction heuristics. No Reference Editor or CKSource source, generated bundles, or documentation were inspected.
