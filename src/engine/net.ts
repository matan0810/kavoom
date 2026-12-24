// WebSocket connection to the game server, with automatic rejoin after a drop.

import { ALIVE_EVERY_MS } from '../../shared/limits.ts';
import {
  checkServerMessage,
  type ClientMessage,
  type ServerMessage,
} from '../../shared/protocol.ts';

// After a drop, keep trying this long. Phones lose the connection whenever the
// screen locks or the network changes, so this is measured in minutes, not seconds.
const RECONNECT_FOR_MS = 2 * 60 * 1000;
const FIRST_RETRY_MS = 500;
const LONGEST_WAIT_MS = 5000;
// A phone can wake up holding a connection that is already dead without
// knowing it. Coming back to the page, we ask the server for a sign of life.
const ALIVE_CHECK_MS = 3000;

// A seat in a room: what it takes to get back into it.
export interface Seat {
  code: string;
  token: string;
}

// Who this player is online.
export interface Identity {
  name: string;
  color: number;
}

export interface NetEvents {
  message: (msg: ServerMessage) => void;
  status: (status: 'reconnecting' | 'ok') => void;
  down: () => void;
}

export class Net {
  session: Seat | null = null; // once in a room
  done = false;
  private readonly url: string;
  private readonly on: NetEvents;
  private readonly identity: () => Identity;
  private ws: WebSocket | null = null;
  private heard = 0; // messages received so far
  private readonly alive: ReturnType<typeof setInterval>;

  // url: the rooms' address, without the room. identity: sent again when rejoining.
  constructor(url: string, on: NetEvents, identity: () => Identity) {
    this.url = url;
    this.on = on;
    this.identity = identity;
    document.addEventListener('visibilitychange', this.onVisible);
    // Players in a lobby may be quiet for long; the server drops a connection it never hears.
    this.alive = setInterval(() => this.send({ t: 'alive' }), ALIVE_EVERY_MS);
  }

  private readonly onVisible = () => {
    if (!document.hidden) this.checkAlive();
  };

  // room: 'new', 'quick' or a room code. Who we are goes in the first message, not here.
  open(room: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${this.url}?room=${room}`); // throwing here rejects the promise
      this.ws = ws;
      let opened = false;
      const timer = setTimeout(() => {
        if (opened) return;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
        reject(new Error('timeout'));
      }, 5000);
      ws.onopen = () => {
        opened = true;
        clearTimeout(timer);
        resolve();
      };
      ws.onmessage = (e) => {
        this.heard++;
        const m = parse(e.data);
        if (!m) return; // broken or unknown: dropped (shared/protocol.ts)
        if (m.t === 'joined') this.session = { code: m.code, token: m.token };
        this.on.message(m);
      };
      ws.onclose = () => {
        clearTimeout(timer);
        if (!opened) return reject(new Error('closed'));
        if (ws === this.ws && !this.done) this.lost();
      };
    });
  }

  // The connection dropped: rejoin the same seat, waiting a little longer each time.
  private async lost(): Promise<void> {
    const { session } = this;
    if (!session) return this.giveUp();
    this.on.status('reconnecting');
    const giveUpAt = Date.now() + RECONNECT_FOR_MS;
    let wait = FIRST_RETRY_MS;
    while (!this.done && Date.now() < giveUpAt) {
      await this.pause(wait);
      wait = Math.min(wait * 2, LONGEST_WAIT_MS);
      if (this.done) return;
      try {
        await this.open(session.code);
        this.send({ t: 'rejoin', ...(this.session ?? session), ...this.identity() });
        this.on.status('ok');
        return;
      } catch {
        /* try again */
      }
    }
    if (!this.done) this.giveUp();
  }

  private giveUp(): void {
    this.close();
    this.on.down();
  }

  // Wait ms, or less if the device comes back online or the page is shown again.
  private pause(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const wake = () => {
        clearTimeout(timer);
        window.removeEventListener('online', wake);
        document.removeEventListener('visibilitychange', shown);
        resolve();
      };
      const shown = () => {
        if (!document.hidden) wake();
      };
      const timer = setTimeout(wake, ms);
      window.addEventListener('online', wake);
      document.addEventListener('visibilitychange', shown);
    });
  }

  // Ask the server for a sign of life; with none in time, treat the connection as dropped.
  private checkAlive(): void {
    const { ws } = this;
    if (this.done || !this.session || ws?.readyState !== 1) return;
    const heardBefore = this.heard;
    this.send({ t: 'ping', c: performance.now() });
    setTimeout(() => {
      if (ws !== this.ws || this.heard > heardBefore || this.done) return;
      // Closing a dead connection can take long to report, so do not wait for it.
      this.ws = null;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      this.lost();
    }, ALIVE_CHECK_MS);
  }

  send(obj: ClientMessage): void {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  close(): void {
    this.done = true;
    clearInterval(this.alive);
    document.removeEventListener('visibilitychange', this.onVisible);
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
  }
}

// A message from the server, or null when it is not one the game knows.
function parse(data: unknown): ServerMessage | null {
  if (typeof data !== 'string') return null;
  try {
    const m: unknown = JSON.parse(data);
    return checkServerMessage(m) ? m : null;
  } catch {
    return null;
  }
}
