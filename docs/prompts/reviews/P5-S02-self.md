# P5-S02 Self Review — row column add-delete and cell selection

## Scope checked

- Implementation surface: `packages/table/src/*`, `specs/phase-5/tables.md`, ClassicEditor toolbar integration, and browser smoke coverage.
- Clean-room check: used only the project engine primitives and general HTML table semantics; no Reference Editor implementation/docs were consulted.

## Findings

- PASS — model/view/data separation remains explicit: schema and commands mutate model, conversion owns view/data HTML, UI only dispatches commands.
- PASS — table commands operate inside a single `model.change()` batch per user action.
- PASS — tests cover the slice behavior either in `packages/table/tests/table.test.ts` or the P5 Playwright browser smoke.

## Risks / follow-up

- Table selection is command-driven and editing-class based; drag-selection UX can be expanded in a later phase without changing the model contract.
