# §4A Self-Review Report for P4-S02 Link Decorators

## Scope

Added configurable automatic/manual link decorators under `link.decorators`, default external automatic target/rel, default manual `openInNewTab`, model attributes `linkDecorator:<id>`, UI checkboxes, and incremental wrapper refresh.

## Evidence

- Unit: manual decorator command case emits `target="_blank" rel="noopener noreferrer"`.
- Unit: external default decorator appears on HTTP(S) links.
- Type/build gates covered by `@editor-clone/link` and ClassicEditor checks.

## Risks checked

- Automatic decorators do not add model state.
- Manual decorator attributes are removed by unlink and Backspace autolink unwrap.
- `rel` tokens merge rather than duplicate.
- Decorator config rejects unsafe attribute names/values.

## Known deferrals

- No per-decorator custom UI grouping beyond simple checkboxes.
