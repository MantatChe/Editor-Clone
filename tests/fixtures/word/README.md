# Word paste fixture corpus

Clean-room HTML fixtures for P7-S02 Paste from Office. Each case is a directory:

```
<case-name>/
  input.html              # raw clipboard HTML saved from Word/Excel
  expected-model.json     # canonical model JSON after normalize + upcast
  expected-output.html    # getData() after paste
  metadata.json           # provenance (see below)
```

## metadata.json schema

```json
{
  "source": "word",
  "generator": "human-saved-from-word-<version>",
  "created": "2026-06-11",
  "license": "MIT",
  "category": "lists|tables|headings|images|mixed-inline",
  "notes": "optional"
}
```

## Rules

- Fixtures must be synthesized by saving documents as HTML in a controlled environment.
- Do **not** copy HTML from GPL editor repositories or `@reference-editor/*` packages.
- Add new cases before implementing normalizer stages that claim to handle them.

## Seed cases (TODO)

- `lists/mso-list-decimal/` — decimal list with `mso-list:` markers
- `tables/simple-grid/` — rectangular Word table → P5 model
- `headings/mixed-h1-h3/` — heading styles → P2 heading models
