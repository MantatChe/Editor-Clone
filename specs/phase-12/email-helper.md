# P12-S04 — Email Configuration Helper

## Clean-room scope

`@editor-clone/email-helper` provides an email-composition baseline without consulting Reference Editor/Editor upstream implementation or documentation.

## Behavior

- Export `createEmailEditorConfig()` for integrators who want an email preset. The preset enables `emailHelper`, disables source/media/embed-style commands that are unsuitable for baseline email output, and sanitizes toolbar items.
- Export `inlineEmailStyles()` and `getEmailHtml()` helpers for table-focused inline-style output used by email clients.
- Provide an `EmailHelper` plugin with an `emailHelper` command and toolbar button. Running it marks all existing model tables as layout/plain-output tables and applies a configurable table width.
- Keep the command additive: it does not delete user content or silently remove unsupported model nodes.

## Non-goals

- No sending, SMTP, template hosting, tracking pixels, merge-field delivery, or CSS inlining engine for arbitrary external stylesheets.
- No dependency on Reference Editor/Editor upstream code, docs, or package behavior.

## Acceptance criteria

1. Unit tests cover toolbar sanitization, preset config, command table updates, command reports, inline-style export, data-processor wrapping, and unsupported-command disabling.
2. Playground loads the plugin and exposes `emailHelper` in the P12 toolbar.
3. P12 browser feature matrix validates table preparation and stripped email HTML export.
4. Typecheck, unit tests, build, API extractor, dependency rules, and relevant browser gates pass.
