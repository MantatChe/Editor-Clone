# P5 Closeout §4B Adversarial Review

## Scope

Phase 5 adds the `@editor-clone/table` package and integrates it into ClassicEditor/playground/e2e.

## Risk ledger

- Engine impact: no core engine rewrite was required; table nesting works through existing schema/conversion primitives plus a table-specific invariant post-fixer.
- Selection risk: merge/split use model cell-selection attributes rather than fragile DOM range assumptions.
- Browser risk: live Tab navigation, captions, properties, merge/split, and data output are covered by a real Chromium Playwright smoke.
- Compliance risk: clean-room boundary preserved; no Reference Editor docs/source used.

## Required gates

- `pnpm --filter @editor-clone/table typecheck`
- `pnpm --filter @editor-clone/table test`
- `pnpm --filter @editor-clone/table build`
- `pnpm --filter @editor-clone/classic-editor typecheck`
- `pnpm --filter @editor-clone-app/e2e exec playwright test --grep "P5 table"`
- Full repo typecheck/test/build/browser/API/license/similarity gates before the final phase tag.
