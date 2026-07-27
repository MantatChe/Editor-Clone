// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';

import {
	AWARENESS_MESSAGE_TYPE,
	AWARENESS_PROTOCOL_VERSION,
	AwarenessProtocol,
	AwarenessProtocolError,
	bindAwarenessToWebSocket,
	decodeAwarenessMessage,
	type AwarenessMessage,
} from '../src/index.js';

const alicePosition = { rootName: 'main', path: [0, 1] };
const aliceSelection = {
	ranges: [
		{
			start: { rootName: 'main', path: [0, 1] },
			end: { rootName: 'main', path: [0, 3] },
		},
	],
	isBackward: false,
};

function createClock(start = 1_000): { now: () => number; tick: (ms: number) => number } {
	let current = start;
	return {
		now: () => current,
		tick: ms => {
			current += ms;
			return current;
		},
	};
}

function createProtocol(clientId: string, now = () => 1_000): AwarenessProtocol {
	return new AwarenessProtocol({
		clientId,
		user: { id: clientId, name: clientId.toUpperCase(), metadata: { role: 'author' } },
		now,
	});
}

class FakeSocket {
	readonly sent: string[] = [];
	readyState = 1;
	private readonly _listeners = new Map<string, Set<(event: unknown) => void>>();

	send(data: string): void {
		this.sent.push(data);
	}

	addEventListener(type: 'message' | 'open' | 'close', listener: (event: unknown) => void): void {
		let listeners = this._listeners.get(type);
		if (!listeners) {
			listeners = new Set();
			this._listeners.set(type, listeners);
		}
		listeners.add(listener);
	}

	removeEventListener(type: 'message' | 'open' | 'close', listener: (event: unknown) => void): void {
		this._listeners.get(type)?.delete(listener);
	}

	emit(type: 'message' | 'open' | 'close', event: unknown = {}): void {
		for (const listener of this._listeners.get(type) ?? []) listener(event);
	}
}

describe('AwarenessProtocol', () => {
	it('broadcasts local cursor, selection, and user metadata as a JSON-safe update', () => {
		const clock = createClock();
		const protocol = createProtocol('alice', clock.now);
		const outgoing: AwarenessMessage[] = [];
		protocol.on('outgoing', (_info, event) => outgoing.push((event as { message: AwarenessMessage }).message));

		clock.tick(5);
		const message = protocol.updateLocal({
			cursor: alicePosition,
			selection: aliceSelection,
			metadata: { panel: 'main' },
		});

		expect(message).toEqual(outgoing[0]);
		expect(message.type).toBe(AWARENESS_MESSAGE_TYPE);
		expect(message.schemaVersion).toBe(AWARENESS_PROTOCOL_VERSION);
		expect(message.state.clientId).toBe('alice');
		expect(message.state.cursor).toEqual(alicePosition);
		expect(message.state.selection).toEqual(aliceSelection);
		expect(message.state.user.metadata).toEqual({ role: 'author' });
		expect(message.state.metadata).toEqual({ panel: 'main' });
	});

	it('applies update/sync/remove messages without persisting state', () => {
		const aliceClock = createClock(10);
		const bobClock = createClock(20);
		const alice = createProtocol('alice', aliceClock.now);
		const bob = createProtocol('bob', bobClock.now);

		alice.updateLocal({ cursor: alicePosition, selection: aliceSelection }, { broadcast: false });
		const added = bob.receiveMessage(alice.createUpdateMessage());
		expect(added.added).toEqual(['alice']);
		expect(bob.getRemoteState('alice')?.selection).toEqual(aliceSelection);

		const carol = createProtocol('carol', () => 30);
		carol.updateLocal({ status: 'away' }, { broadcast: false });
		const sync = bob.receiveMessage(carol.createSyncMessage());
		expect(sync.added).toEqual(['carol']);
		expect(bob.getRemoteStates().map(state => state.clientId)).toEqual(['alice', 'carol']);

		const removed = bob.receiveMessage(carol.createRemoveMessage(['alice']));
		expect(removed.removed).toEqual(['alice']);
		expect(bob.getRemoteState('alice')).toBeNull();
	});

	it('keeps repeated local updates monotonic inside one clock tick', () => {
		const clock = createClock(100);
		const alice = createProtocol('alice', clock.now);
		const bob = createProtocol('bob', clock.now);

		alice.updateLocal({ cursor: alicePosition }, { broadcast: false });
		bob.receiveMessage(alice.createUpdateMessage());
		alice.updateLocal({ selection: aliceSelection }, { broadcast: false });
		const result = bob.receiveMessage(alice.createUpdateMessage());

		expect(result.updated).toEqual(['alice']);
		expect(bob.getRemoteState('alice')?.selection).toEqual(aliceSelection);
	});

	it('ignores stale awareness updates for the same client', () => {
		const clock = createClock(100);
		const alice = createProtocol('alice', clock.now);
		const bob = createProtocol('bob', clock.now);

		clock.tick(10);
		alice.updateLocal({ status: 'online' }, { broadcast: false });
		const fresh = alice.createUpdateMessage();
		bob.receiveMessage(fresh);

		const stale = {
			...fresh,
			state: { ...fresh.state, status: 'away' as const, updatedAt: fresh.state.updatedAt - 1 },
		};
		const result = bob.receiveMessage(stale);

		expect(result.changed).toBe(false);
		expect(bob.getRemoteState('alice')?.status).toBe('online');
	});

	it('sweeps expired remote states from memory', () => {
		const clock = createClock(1_000);
		const alice = createProtocol('alice', clock.now);
		const bob = new AwarenessProtocol({
			clientId: 'bob',
			user: { id: 'bob' },
			now: clock.now,
			staleTimeoutMs: 100,
		});

		bob.receiveMessage(alice.createUpdateMessage());
		expect(bob.getRemoteState('alice')).not.toBeNull();

		clock.tick(101);
		const expired = bob.sweepExpired();
		expect(expired.removed).toEqual(['alice']);
		expect(bob.getRemoteState('alice')).toBeNull();
	});

	it('rejects malformed messages before mutating state', () => {
		const protocol = createProtocol('bob');
		expect(() =>
			protocol.receiveMessage({
				type: AWARENESS_MESSAGE_TYPE,
				schemaVersion: 999,
				kind: 'update',
				senderId: 'alice',
				sentAt: 1,
				state: {},
			}),
		).toThrow(AwarenessProtocolError);
		expect(protocol.getRemoteStates()).toEqual([]);
	});
});

describe('AwarenessWebSocketBridge', () => {
	it('uses the supplied WebSocket for sync, updates, inbound messages, and removal', () => {
		const clock = createClock(1_000);
		const alice = createProtocol('alice', clock.now);
		const bob = createProtocol('bob', clock.now);
		const socket = new FakeSocket();

		const bridge = bindAwarenessToWebSocket(bob, socket);
		expect(decodeAwarenessMessage(socket.sent[0]!) as AwarenessMessage).toMatchObject({
			kind: 'sync',
			senderId: 'bob',
		});

		bob.updateLocal({ cursor: alicePosition });
		expect(decodeAwarenessMessage(socket.sent.at(-1)!) as AwarenessMessage).toMatchObject({
			kind: 'update',
			senderId: 'bob',
		});

		alice.updateLocal({ selection: aliceSelection }, { broadcast: false });
		socket.emit('message', { data: JSON.stringify(alice.createUpdateMessage()) });
		expect(bob.getRemoteState('alice')?.selection).toEqual(aliceSelection);

		bridge.destroy();
		expect(decodeAwarenessMessage(socket.sent.at(-1)!) as AwarenessMessage).toMatchObject({
			kind: 'remove',
			senderId: 'bob',
		});
	});

	it('does not send while the socket is not open', () => {
		const protocol = createProtocol('alice');
		const socket = new FakeSocket();
		socket.readyState = 0;
		bindAwarenessToWebSocket(protocol, socket);
		protocol.updateLocal({ status: 'busy' });
		expect(socket.sent).toEqual([]);
	});

	it('removes listeners on destroy', () => {
		const alice = createProtocol('alice');
		const bob = createProtocol('bob');
		const socket = new FakeSocket();
		const bridge = bindAwarenessToWebSocket(bob, socket, { announceOnBind: false, sendRemoveOnDestroy: false });
		bridge.destroy();

		alice.updateLocal({ cursor: alicePosition }, { broadcast: false });
		socket.emit('message', { data: JSON.stringify(alice.createUpdateMessage()) });
		expect(bob.getRemoteState('alice')).toBeNull();
	});

	it('ignores non-awareness JSON messages on a shared WebSocket', () => {
		const protocol = createProtocol('alice');
		const socket = new FakeSocket();
		bindAwarenessToWebSocket(protocol, socket, { announceOnBind: false });

		socket.emit('message', { data: JSON.stringify({ type: 'editor-clone:operation', payload: { op: 'noop' } }) });

		expect(protocol.getRemoteStates()).toEqual([]);
	});

	it('surfaces invalid inbound socket payloads', () => {
		const protocol = createProtocol('alice');
		const socket = new FakeSocket();
		bindAwarenessToWebSocket(protocol, socket, { announceOnBind: false });
		expect(() => socket.emit('message', { data: '{' })).toThrow(AwarenessProtocolError);
	});
});
