// The Durable Object behind one room code: hands the platform's WebSockets and timer to
// RoomHost. The room lives in memory only and nothing is stored. The open connections, which
// all send a sign of life, keep the object in memory; once idle, Cloudflare removes it.

import { DurableObject } from 'cloudflare:workers';
import { lobby, type Env } from './env.ts';
import { RoomHost } from './roomHost.ts';
import { refuseSocket } from './refuse.ts';

const TICK_MS = 1000 / 60;

export class GameRoom extends DurableObject<Env> {
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly host = new RoomHost({
    now: () => performance.now(),
    log: (line) => console.log(line),
    report: (code, open, members) => {
      // A lost report only makes "quick game" open another room.
      this.ctx.waitUntil(
        lobby(this.env)
          .report(code, open, members)
          .catch(() => {}),
      );
    },
  });

  reserve(code: string, isPublic: boolean): boolean {
    return this.host.reserve(code, isPublic);
  }

  override fetch(): Response {
    const { 0: client, 1: server } = new WebSocketPair();
    const connection = this.host.connect({
      send: (text) => server.send(text),
      close: (code) => server.close(code),
    });
    if (!connection) return refuseSocket('busy');
    server.accept();
    server.addEventListener('message', (e) => connection.message(e.data));
    server.addEventListener('close', () => connection.closed());
    server.addEventListener('error', () => connection.closed());
    this.timer ??= setInterval(() => this.tick(), TICK_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  private tick(): void {
    this.host.tick();
    if (!this.host.idle || this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }
}
