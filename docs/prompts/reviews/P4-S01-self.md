# §4A Self-Review Report for P4-S01 Basic Link

## Scope

Implemented clean-room basic links in `packages/link`: `linkHref` text attribute, safe href normalization, upcast/downcast, `link`/`unlink` commands, toolbar dialog, Ctrl+K wiring, ClassicEditor/playground integration.

## Evidence

- Unit: `pnpm --filter @editor-clone/link test` passes link command/upcast/UI cases.
- Browser: `pnpm --filter @editor-clone-app/e2e exec playwright test -g "Phase 4 link" --project=chromium` passes real UI flow.
- Build/type: `pnpm --filter @editor-clone/link typecheck`, `pnpm --filter @editor-clone/link build`, `pnpm --filter @editor-clone/classic-editor typecheck` pass.

## Risks checked

- Unsafe URL schemes rejected by `normalizeLinkHref()`.
- Link is not marked as a formatting attribute; Remove Format should not erase it.
- Selection collapses to range end after applying link, matching existing inline command behavior.
- Inline code is skipped by command helpers.

## Known deferrals

- No geometric floating balloon yet; current UI is a compact toolbar popover.
- No link preview/open behavior.
