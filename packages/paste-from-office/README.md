# @editor-clone/paste-from-office

Detects Microsoft Office and Google Docs clipboard HTML and normalizes it before P7-S01 HTML paste upcast.

## P7-S02 tracer scope

- Office HTML detection (`detectOfficeHtml`)
- Normalizer chain: conditional comments, VML, MSO span flattening, list reconstruction
- Clipboard `prepareOfficeHtml` hook wired by `PasteFromOfficeEditing`

See `specs/phase-7/paste-from-office.md` for the full roadmap.
