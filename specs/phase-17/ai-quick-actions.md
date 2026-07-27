# P17-S02 — AI Quick Actions

Status: implemented as `@editor-clone/ai-quick-actions`.

## Scope

- Adds the `aiQuickAction` command for non-collapsed selections.
- Adds predefined actions: Simplify, Shorten, Expand, Fix grammar, and Translate.
- Reads an integrator-provided `AiProvider` from `aiQuickActions.provider` or per-command options.
- Builds provider-neutral prompts and streams `TextChunk` output into the selected range.
- Maintains an editing-only `aiQuickAction:preview` marker over streamed replacement text.
- Tracks an `AiQuickActionSession` with original text, streamed replacement text, state, and inline diff parts.
- Adds `aiQuickActions` UI component plus an optional selection-anchored balloon mounted from `aiQuickActions.container` or the editor editable host.
- Supports reject/restore and accept/clear-preview flows.

## Clean-room and provider boundary

This package depends on `@editor-clone/ai-core` only for the provider interface and stream chunks. It ships no provider SDK, endpoint, key, or vendor-specific integration. The integrator supplies the provider and can route requests through `@editor-clone/ai-gateway` or any compatible gateway.

No the reference editor vendor implementation, documentation, or generated bundle was used.
