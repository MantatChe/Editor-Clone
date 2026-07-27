# @editor-clone/ai-translate

Provider-neutral AI translation plugin for the clean-room editor.

`AiTranslate` translates either the current non-collapsed selection or the full document. It keeps the editor structure intact by translating text segments in place and previewing every replacement through Track Changes suggestions. Accepting the session commits translated text; rejecting it restores the original text.

The package accepts an `AiProvider` from `@editor-clone/ai-core`. It does not bundle provider SDKs, endpoints, API keys, or vendor-specific request code.
