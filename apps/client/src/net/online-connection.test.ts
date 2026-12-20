import { Msg } from '@zodiac/protocol';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createOnlineConnection, type OnlineView } from './online-connection';

/** A room the fake SDK hands out; records what the connection does with it. */
type FakeRoom = { id: number; sent: string[]; leave: ReturnType<typeof vi.fn> };

const pending: { resolve: (room: FakeRoom) => void }[] = [];
const rooms: FakeRoom[] = [];

vi.mock('@colyseus/sdk', () => ({
  Client: class {
    joinOrCreate(): Promise<unknown> {
      const room: FakeRoom & Record<string, unknown> = {
        id: rooms.length,
        sent: [],
        leave: vi.fn(() => Promise.resolve(1000)),
        send(type: string) {
          room.sent.push(type);
        },
        sendBytes: () => undefined,
        onMessage: () => () => undefined,
        onDrop: () => undefined,
        onReconnect: () => undefined,
        onLeave: () => undefined,
        connection: { isOpen: true },
        ping: (callback: (ms: number) => void) => callback(42),
      };
      rooms.push(room);
      return new Promise((resolve) => pending.push({ resolve: () => resolve(room) }));
    }
  },
}));

function setup() {
  const views: OnlineView[] = [];
  const server = { url: 'http://test', accessToken: () => Promise.resolve('token') };
  const connection = createOnlineConnection(server, {
    onView: (view) => views.push(view),
    onMatchBegin: () => undefined,
    onMatchEnd: () => undefined,
    onOpponentBack: () => undefined,
  });
  return { connection, views };
}

/** Lets the dynamic SDK import and the join promise settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  pending.length = 0;
  rooms.length = 0;
});

describe('joining while a join is still in flight', () => {
  it('gives back the seat of a join that a newer one replaced', async () => {
    const { connection } = setup();
    const first = connection.quickMatch();
    await settle();
    const second = connection.quickMatch();
    await settle();
    expect(rooms).toHaveLength(2);

    for (const { resolve } of pending) resolve(rooms[0] as FakeRoom);
    await Promise.all([first, second]);

    const [old, current] = rooms as [FakeRoom, FakeRoom];
    expect(old.leave).toHaveBeenCalled();
    expect(old.sent).toEqual([]);
    expect(current.leave).not.toHaveBeenCalled();
    expect(current.sent).toEqual([Msg.RoomReady]);
  });

  it('gives back the seat when the player leaves before the join lands', async () => {
    const { connection, views } = setup();
    const joining = connection.quickMatch();
    await settle();
    connection.leave();
    pending[0]?.resolve(rooms[0] as FakeRoom);
    await joining;

    expect(rooms[0]?.leave).toHaveBeenCalled();
    expect(rooms[0]?.sent).toEqual([]);
    expect(views.at(-1)?.status).toBe('idle');
    expect(connection.transport).toBeNull();
  });
});
