# @editor-clone/ai-gateway

Reference clean-room AI gateway for P17-S01. It proxies editor-owned requests to an integrator-selected OpenAI-compatible HTTP endpoint without shipping a vendor SDK or embedding provider credentials in editor packages.

```ts
import { createAiGatewayFastifyServer, createOpenAiCompatibleChatUrl } from '@editor-clone/ai-gateway';

const { app } = createAiGatewayFastifyServer({
  upstreamUrl: createOpenAiCompatibleChatUrl(process.env.AI_GATEWAY_UPSTREAM_URL!),
  tokenProvider: () => process.env.AI_GATEWAY_API_KEY,
});

await app.listen({ host: '127.0.0.1', port: 8787 });
```

Routes:

- `GET /healthz`
- `POST /v1/chat/completions`
- `POST /ai/chat/completions`
- `POST /ai/generate`

The gateway forwards JSON request bodies, preserves streaming SSE response bodies, strips hop-by-hop response headers, and only forwards caller request headers that the integrator explicitly allowlists through `forwardRequestHeaders`.
