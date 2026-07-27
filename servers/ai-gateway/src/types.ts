// SPDX-License-Identifier: MIT

export type MaybePromise<T> = T | Promise<T>;

export interface AiGatewayTokenContext {
	readonly body: Record<string, unknown>;
	readonly requestHeaders: Readonly<Record<string, string>>;
}

export type AiGatewayTokenProvider = (context: AiGatewayTokenContext) => MaybePromise<string | null | undefined>;

export type AiGatewayUpstreamResolver = (context: AiGatewayTokenContext) => MaybePromise<string>;

export interface AiGatewayControllerOptions {
	readonly upstreamUrl: string | AiGatewayUpstreamResolver;
	readonly fetch?: typeof fetch;
	readonly tokenProvider?: AiGatewayTokenProvider;
	readonly authHeader?:
		| string
		| ((token: string, context: AiGatewayTokenContext) => MaybePromise<readonly [string, string]>);
	readonly headers?: HeadersInit | ((context: AiGatewayTokenContext) => MaybePromise<HeadersInit>);
	readonly forwardRequestHeaders?: readonly string[];
}

export interface AiGatewayProxyInput {
	readonly body: unknown;
	readonly requestHeaders?: Readonly<Record<string, string | undefined>>;
	readonly signal?: AbortSignal;
}

export interface AiGatewayProxyResult {
	readonly status: number;
	readonly headers: Readonly<Record<string, string>>;
	readonly body: ReadableStream<Uint8Array>;
}

export interface AiGatewayControllerLike {
	proxyChatCompletions(input: AiGatewayProxyInput): Promise<AiGatewayProxyResult>;
}
