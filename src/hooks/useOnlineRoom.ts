// The connection to an online room: create, join, leave, and the lobby state.
// Lobby messages become React state; match messages (60 snapshots a second)
// go straight to the game engine and never touch React.

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientMessage,
  FirstMessage,
  RoomMessage,
  ServerMessage,
} from '../../shared/protocol.ts';
import type { StringKey } from '../i18n/strings.ts';
import { LINKED_ROOM } from '../state/settings.ts';
import { Net, type Identity, type Seat } from '../engine/net.ts';
import { game } from '../engine/index.ts';
import { clearSession, loadSession, saveSession } from '../state/session.ts';

// Server answers that end our claim on a seat, so the device forgets it.
const SEAT_GONE = ['noroom', 'kicked', 'locked', 'full'];

const ERRORS: Record<string, StringKey> = {
  noroom: 'errNoroom',
  full: 'errFull',
  busy: 'errBusy',
  locked: 'errLocked',
  kicked: 'errKicked',
};

const CONNECT_FOR_MS = 10000; // one failed try on a phone's network is not the last word
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Open the connection, trying again for a few seconds.
// Returns true once connected, false when it is time to give up.
async function openPatiently(net: Net, room: string): Promise<boolean> {
  const giveUpAt = Date.now() + CONNECT_FOR_MS;
  for (;;) {
    try {
      await net.open(room);
      return true;
    } catch {
      if (net.done || !navigator.onLine || Date.now() > giveUpAt) return false;
      await sleep(1000);
    }
  }
}

const serverUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

// The room to ask the server for (worker/src/index.ts).
function roomFor(first: FirstMessage): string {
  if (first.t === 'create') return 'new';
  return first.t === 'quick' ? 'quick' : first.code;
}

// A line about the connection, for the menu: a strings.ts key, or ''.
export type Status = StringKey | '';

export interface OnlineRoom {
  room: RoomMessage | null; // the last 'room' message, or null outside a room
  you: number; // this player's id in the room
  status: Status;
  busy: boolean;
  saved: Seat | null; // a seat this device can return to
  connect: (first: FirstMessage) => Promise<void>;
  rejoin: () => void;
  leave: () => void;
  send: (msg: ClientMessage) => void;
  isHost: boolean;
}

// identity: sent when creating, joining and rejoining.
export function useOnlineRoom(identity: Identity): OnlineRoom {
  const [room, setRoom] = useState<RoomMessage | null>(null);
  const [you, setYou] = useState(0);
  const [status, setStatus] = useState<Status>('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(() => loadSession());
  const net = useRef<Net | null>(null);
  const youRef = useRef(0);
  const latestIdentity = useRef(identity);
  latestIdentity.current = identity;

  const send = useCallback((msg: ClientMessage) => {
    net.current?.send(msg);
  }, []);

  // why: a strings.ts key for the status line. Leaving on purpose (why = '')
  // gives up the seat; losing the connection keeps it, to come back to.
  const leave = useCallback((why: Status = '', forget = why === '') => {
    if (forget) {
      clearSession();
      setSaved(null);
    } else {
      setSaved(loadSession());
    }
    if (net.current) {
      net.current.send({ t: 'leave' });
      net.current.close();
    }
    net.current = null;
    game.send = null;
    setRoom(null);
    setStatus(why);
    if (game.mode === 'online' && game.state !== 'idle') game.stop();
    if (location.hash) history.replaceState(history.state, '', location.pathname);
  }, []);

  const onMessage = useCallback(
    (m: ServerMessage) => {
      switch (m.t) {
        case 'joined':
          youRef.current = m.you;
          setYou(m.you);
          saveSession(m);
          // The code from a shared link has done its job; a clean address also
          // keeps it out of the history entries the Back button walks through.
          if (location.hash) history.replaceState(history.state, '', location.pathname);
          break;
        case 'room':
          setRoom(m);
          setStatus('');
          break;
        case 'round':
          if (net.current?.session) saveSession(net.current.session); // still here: keep it fresh
          game.onlineRound(m, youRef.current);
          break;
        case 's':
          game.onlineSnapshot(m);
          break;
        case 'pong':
          game.onlinePong(m);
          break;
        case 'gone':
          game.onlineGone(m);
          break;
        case 'roundEnd':
          game.onlineRoundEnd(m);
          break;
        case 'error':
          // Refused at the door, or the room is gone: either way we are not in one.
          leave(
            (Object.hasOwn(ERRORS, m.code) && ERRORS[m.code]) || 'lost',
            SEAT_GONE.includes(m.code),
          );
          break;
      }
    },
    [leave],
  );

  // first: the opening message. Joining a room this device has a seat in
  // becomes a rejoin, so it takes back that seat instead of making a second one.
  const connect = useCallback(
    async (first: FirstMessage) => {
      if (net.current) return;
      const seat = loadSession();
      if (first.t === 'join' && seat?.code === first.code) first = { t: 'rejoin', ...seat };
      setBusy(true);
      setStatus(first.t === 'rejoin' ? 'returning' : 'connecting');
      const mine = new Net(
        serverUrl(),
        {
          message: (m) => {
            if (mine === net.current) onMessage(m);
          },
          status: (s) => {
            if (mine === net.current) setStatus(s === 'ok' ? '' : 'reconnecting');
          },
          down: () => {
            if (mine !== net.current) return;
            net.current = null;
            leave('lost');
          },
        },
        () => latestIdentity.current,
      );
      net.current = mine;
      game.send = (msg) => mine.send(msg);
      if (await openPatiently(mine, roomFor(first))) {
        setStatus('');
        mine.send({ ...first, ...latestIdentity.current });
      } else if (net.current === mine) {
        net.current = null;
        setStatus(navigator.onLine ? 'noServer' : 'offline');
      }
      setBusy(false);
    },
    [leave, onMessage],
  );

  // Opening the game with a seat to return to (a reload, a closed tab, a phone
  // that dropped the page) goes straight back to it.
  useEffect(() => {
    const seat = loadSession();
    if (seat && (!LINKED_ROOM || LINKED_ROOM === seat.code)) void connect({ t: 'rejoin', ...seat });
    // Only on the first render: later returns are the player's choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Closing the tab's component tree closes the socket too.
  useEffect(() => () => net.current?.close(), []);

  const rejoin = useCallback(() => {
    if (saved) void connect({ t: 'rejoin', ...saved });
  }, [saved, connect]);

  return {
    room,
    you,
    status,
    busy,
    saved,
    connect,
    rejoin,
    leave: useCallback(() => leave(), [leave]),
    send,
    isHost: !!room && room.host === you,
  };
}
