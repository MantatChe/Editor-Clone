# P17-S01 — AI Provider Abstraction (`@editor-clone/ai-core`)

Status: implemented as a provider-neutral package.

## Scope

- Defines `AiProvider.generate(prompt, options): AsyncIterable<TextChunk>`.
- Supports string prompts and structured chat messages.
- Adds `HttpStreamingAiProvider` for integrator-owned gateways and local HTTP backends.
- Keeps authentication outside the package via `AuthTokenProvider` callbacks.
- Adds rate-limiting hooks plus an in-memory token-bucket limiter.
- Adds stream readers for plain text, JSON lines, and SSE JSON text streams.
- Adds `AiProviderRegistry` for selecting among multiple configured backends.
- Adds `@editor-clone/ai-gateway` as the reference OpenAI-compatible proxy server.

## Provider-neutral backend model

The package does not ship vendor SDKs, provider keys, fixed endpoints, or provider-specific API ownership. Integrators configure:

- endpoint resolution;
- request body construction;
- optional dynamic headers;
- token callbacks;
- stream parsing paths.

This supports OpenAI-like, Anthropic-like, local OpenAI-compatible, and fully custom gateways without baking any provider implementation into the editor package. The reference `servers/ai-gateway` package is intentionally a configurable HTTP proxy: it has no vendor SDK and receives upstream URL, token callback, and allowlisted forwarded headers from the integrator.

## Example

```ts
const provider = new HttpStreamingAiProvider({
  endpoint: '/ai/generate',
  getToken: async () => sessionToken,
  buildBody: ({ prompt, options }) => ({
    model: options.model,
    messages: normalizePromptMessages(prompt),
    stream: true,
  }),
  parseResponse: response => readSseJsonText(response, { textPaths: ['delta.text', 'choices.0.delta.content'] }),
});
```

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used. The package is built from the local Phase 17 plan and project-owned tests only.
