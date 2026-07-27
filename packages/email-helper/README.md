# @editor-clone/email-helper

P12-S04 clean-room email-composition helper for Editor Clone.

The package provides:

- `EmailHelper` editing/UI plugins and an `emailHelper` toolbar command that marks existing tables as layout/plain-output tables and applies a conservative full-width email baseline.
- A data-processor wrapper plus `inlineEmailStyles()` / `getEmailHtml()` helpers for email-safe inline table and cell styles.
- `createEmailEditorConfig()` and toolbar sanitizers that disable or remove features known to be unsuitable for baseline email composition.

This implementation is based only on this repository's P12 plan and local package contracts; it does not depend on Reference Editor/Editor upstream source or documentation.
