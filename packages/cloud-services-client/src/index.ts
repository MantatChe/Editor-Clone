// SPDX-License-Identifier: MIT

export { createAuthenticatedProtocols, createAuthenticatedWebSocketUrl, JwtTokenManager } from './auth.js';
export { CloudServicesClient } from './client.js';
export { CloudServicesClientError } from './errors.js';
export { CloudServicesMultiplexSocket } from './socket.js';
export type {
	CloudServicesAuthOptions,
	CloudServicesClientOptions,
	CloudServicesClientParts,
	CloudServicesConnectResult,
	CloudServicesEndpointProvider,
	CloudServicesMultiplexSocketOptions,
	CloudServicesNativeSocketLike,
	CloudServicesSocketEventType,
	CloudServicesSocketFactory,
	CloudServicesSocketListener,
	CloudServicesToken,
	CloudServicesTokenManager,
	CloudServicesTokenManagerOptions,
	CloudServicesTokenProvider,
	CloudServicesTokenReason,
	CloudServicesTokenRequest,
} from './types.js';
