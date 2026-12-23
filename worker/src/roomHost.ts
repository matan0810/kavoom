// Runs one online room: its connections, its clock and its limits. No Workers API here, so
// it is tested with plain objects standing in for connections (tests/roomhost.test.js).
// The rules of the room itself are in room.js.

import { LIMITS } from '../../shared/limits.js';
import { REPORT_EVERY_MS } from './publicRooms.ts';
import { Room, SEAT_GRACE } from './room.js';

const HEALTH_EVERY_MS = 60_000;
const LATE_MS = 50; // a tick this late is one a player may notice
const LONG_PAUSE_MS = 150; // a wait for a snapshot that a player would notice
const MAX_TICK_SECONDS = 0.25;

export interface Socket {
  send(text: string): void;
  close(code: number): void;
}

interface Member {
  id: number;
  send: ((text: string) => void) | null;
}

export interface Connection {
  message(data: unknown): void;
  closed(): void;
}

interface Client {
  socket: Socket;
  send: (text: string) => void;
  member: Member | null;
  heard: number; // the last message of any kind
  acted: number; // the last message that was more than a sign of life
  windowStart: number;
  count: number;
}

interface Options {
  now: () => number; // milliseconds, only ever going forward
  log: (line: string) => void;
  // A public room's seats changed (or it is time to say so again).
  report?: (code: string, open: boolean, members: number) => void;
}

type Message = Record<string, unknown> & { t: string };

function parse(data: string): Message | null {
  try {
    const msg: unknown = JSON.parse(data);
    if (!msg || typeof msg !== 'object' || !('t' in msg) || typeof msg.t !== 'string') return null;
    return { ...msg, t: msg.t };
  } catch {
    return null;
  }
}

export class RoomHost {
  room: Room | null = null;
  private reserved: { code: string; isPublic: boolean; until: number } | null = null;
  private readonly clients = new Set<Client>();
  private readonly options: Options;
  private lastTick: number | null = null;
  private health = { late: 0, worst: 0, since: 0 };
  private reported = { text: '', at: 0 };

  constructor(options: Options) {
    this.options = options;
  }

  // Nobody is connected and no room is open: the clock can stop.
  get idle(): boolean {
    return !this.room && this.clients.size === 0;
  }

  // Keep this code for a player who is about to open the room, or, for a public room, to
  // join it. False if the code is taken or the public room has no seat for a stranger.
  reserve(code: string, isPublic: boolean): boolean {
    const now = this.options.now();
    if (this.room) return isPublic && this.openToStrangers();
    if (this.reserved && now < this.reserved.until) return isPublic && this.reserved.isPublic;
    this.reserved = { code, isPublic, until: now + LIMITS.reservationMs };
    return true;
  }

  // A new WebSocket, or null if the room has too many already.
  connect(socket: Socket): Connection | null {
    if (this.clients.size >= LIMITS.connectionsPerRoom) return null;
    const now = this.options.now();
    if (this.idle) this.lastTick = null;
    const client: Client = {
      socket,
      send: (text) => {
        try {
          socket.send(text);
        } catch {
          // Closed a moment ago; closed() follows.
        }
      },
      member: null,
      heard: now,
      acted: now,
      windowStart: now,
      count: 0,
    };
    this.clients.add(client);
    return {
      message: (data) => this.message(client, data),
      closed: () => this.drop(client),
    };
  }

  private message(client: Client, data: unknown): void {
    if (!this.clients.has(client)) return;
    const now = this.options.now();
    if (now - client.windowStart > 1000) {
      client.windowStart = now;
      client.count = 0;
    }
    if (++client.count > LIMITS.messagesPerSecond) return this.drop(client, 1008);
    if (typeof data !== 'string' || data.length > LIMITS.messageBytes)
      return this.drop(client, 1009);
    client.heard = now;
    const msg = parse(data);
    if (!msg) return;
    if (msg.t !== 'alive') client.acted = now;
    try {
      // This member has rejoined on a newer connection: this one is no longer theirs.
      if (client.member && client.member.send !== client.send) client.member = null;
      if (client.member && this.room) {
        this.room.handle(client.member.id, msg);
        if (msg.t === 'leave') {
          client.member = null;
          this.drop(client, 1000);
        }
      } else this.enter(client, msg);
    } catch (e) {
      this.options.log(`message failed: ${reason(e)}`);
    }
  }

  // The first message: open the room, or take a seat in it.
  private enter(client: Client, msg: Message): void {
    if (!['create', 'quick', 'join', 'rejoin'].includes(msg.t)) return;
    if (!this.room && (msg.t === 'create' || msg.t === 'quick')) this.open(msg.t === 'quick');
    const { room } = this;
    // "create" is only for the one who opened the room; anyone later has to join it.
    const wrongDoor = msg.t === 'create' && room && room.members.length > 0;
    if (!room || wrongDoor || (msg.t === 'quick' && !room.public))
      return this.refuse(client, 'noroom');
    const back =
      msg.t === 'rejoin' && typeof msg.token === 'string'
        ? room.reconnect(msg.token, client.send)
        : null;
    client.member = back ?? room.add(msg.name, msg.color, client.send);
    if (!client.member) this.refuse(client, room.refusal() ?? 'full');
  }

  private open(isPublic: boolean): void {
    const { reserved } = this;
    if (!reserved || reserved.isPublic !== isPublic || this.options.now() >= reserved.until) return;
    this.room = new Room(reserved.code, undefined, { isPublic });
    this.reserved = null;
    this.health = { late: 0, worst: 0, since: this.options.now() };
  }

  private refuse(client: Client, code: string): void {
    client.send(JSON.stringify({ t: 'error', code }));
    this.drop(client, 1000);
  }

  // Forget a connection. With a code, close it from this side too.
  private drop(client: Client, closeCode?: number): void {
    if (!this.clients.delete(client)) return;
    if (closeCode !== undefined) {
      try {
        client.socket.close(closeCode);
      } catch {
        // Already closed.
      }
    }
    try {
      if (client.member && this.room) this.room.disconnect(client.member.id, client.send);
    } catch (e) {
      this.options.log(`disconnect failed: ${reason(e)}`);
    }
  }

  // Call about 60 times a second while not idle.
  tick(): void {
    const now = this.options.now();
    const passed = this.lastTick === null ? 0 : now - this.lastTick;
    this.lastTick = now;
    const late = passed - 1000 / 60;
    if (late > LATE_MS) this.health.late++;
    this.health.worst = Math.max(this.health.worst, late);

    this.dropDead(now);
    if (!this.room) return;
    try {
      this.room.tick(Math.min(MAX_TICK_SECONDS, passed / 1000));
    } catch (e) {
      this.options.log(`a room failed, closing it: ${reason(e)}`);
      this.room.broadcast({ t: 'error', code: 'lost' });
      return this.closeRoom();
    }
    // A room goes once no person holds a seat, or nobody has been here for the seat grace.
    if (this.room.abandoned() || this.room.emptyFor > SEAT_GRACE) return this.closeRoom();
    this.reportSeats(now);
    if (now - this.health.since >= HEALTH_EVERY_MS) this.logHealth(now);
  }

  private dropDead(now: number): void {
    const inLobby = this.room?.state !== 'match';
    for (const client of this.clients) {
      const newcomer = !client.member && !this.room;
      if (
        now - client.heard > LIMITS.silentMs ||
        (inLobby && now - client.acted > LIMITS.idleLobbyMs) ||
        (newcomer && now - client.heard > LIMITS.firstMessageMs)
      )
        this.drop(client, 1001);
    }
  }

  private closeRoom(): void {
    const { room } = this;
    this.room = null;
    if (room?.public) this.options.report?.(room.code, false, 0);
    this.reported = { text: '', at: 0 };
    for (const client of this.clients) this.drop(client, 1000);
  }

  private openToStrangers(): boolean {
    const { room } = this;
    return !!room && room.public && room.state === 'lobby' && !room.refusal();
  }

  private reportSeats(now: number): void {
    const { room } = this;
    if (!room?.public) return;
    const open = this.openToStrangers();
    const text = `${open} ${room.members.length}`;
    if (text === this.reported.text && now - this.reported.at < REPORT_EVERY_MS) return;
    this.reported = { text, at: now };
    this.options.report?.(room.code, open, room.members.length);
  }

  // Once a minute while people are here: did the clock run late, and how did the
  // connections do. Numbers only, nothing that says who played or in which room.
  private logHealth(now: number): void {
    const { late, worst } = this.health;
    this.health = { late: 0, worst: 0, since: now };
    if (!this.room) return;
    const players = this.room.humans().length;
    const net = this.room.takeNetFigures();
    if (!players) return;
    this.options.log(
      `health: ${players} players, ticks over ${LATE_MS} ms late: ${late}, ` +
        `worst ${worst.toFixed(0)} ms`,
    );
    const trips = [...net.roundTrips].sort((a, b) => a - b);
    if (!trips.length) return;
    const long = net.pauses.filter((ms) => ms > LONG_PAUSE_MS).length;
    this.options.log(
      `connections: round trip median ${ms(trips[trips.length >> 1])}, worst ${ms(trips.at(-1))}; ` +
        `pauses over ${LONG_PAUSE_MS} ms in ${long} of ${net.pauses.length} reports, ` +
        `worst ${ms(Math.max(0, ...net.pauses))}; ` +
        `late key presses ${net.latePresses} of ${net.presses}`,
    );
  }
}

const ms = (value: number | undefined) => `${(value ?? 0).toFixed(0)} ms`;
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));
