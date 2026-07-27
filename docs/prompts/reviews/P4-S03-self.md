# §4A Self-Review Report for P4-S03 AutoLink

## Scope

Implemented `AutoLink` in `packages/link/src/autolink/`: detects URL-like tokens after whitespace, applies `linkHref`, and intercepts immediate Backspace to remove only generated link attributes.

## Evidence

- Unit: model insertion of `example.com ` autolinks and Backspace unwraps only conversion.
- Browser: real keyboard path in Chromium autolinks `example.com ` and Backspace restores plain text.

## Risks checked

- Trigger requires collapsed selection and trailing whitespace.
- Existing linked text is not relinked.
- Re-entry is guarded while applying the generated attribute batch.
- Backspace affordance is bounded to the stored parent/offsets.

## Known deferrals

- More internationalized URL detection and punctuation heuristics can be expanded later.
