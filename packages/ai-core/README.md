# @editor-clone/ai-core

Provider-neutral AI primitives for P17-S01. The package defines the streaming `AiProvider` contract used by later AI features and includes only configurable transport utilities: no vendor SDK, no bundled provider key, and no hard-coded provider endpoint.

```ts
import {
  HttpStreamingAiProvider,
  normalizePromptMessages,
  readSseJsonText,
  staticTokenProvider,
} from '@editor-clone/ai-core';

const provider = new HttpStreamingAiProvider({
  endpoint: '/ai/generate',
  getToken: staticTokenProvider('user-session-token'),
  buildBody: ({ prompt, options }) => ({
    model: options.model,
    messages: normalizePromptMessages(prompt),
    stream: true,
  }),
  parseResponse: response =>
    readSseJsonText(response, {
      textPaths: ['delta.text', 'choices.0.delta.content'],
    }),
});

for await (const chunk of provider.generate('Improve clarity', { model: 'gateway-default' })) {
  console.log(chunk.text);
}
```

Integrators can point the HTTP provider at their own gateway for OpenAI-like, Anthropic-like, local OpenAI-compatible, or fully custom backends by changing the body builder and stream parser options.

For local development or deployment behind your own boundary, pair this package with the reference `@editor-clone/ai-gateway` server and point `endpoint` at that gateway. The gateway remains integrator-configured and does not add provider SDK code to `@editor-clone/ai-core`.
