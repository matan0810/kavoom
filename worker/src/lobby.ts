// The one Durable Object that sends "quick game" players to a public room.

import { DurableObject } from 'cloudflare:workers';
import { newRoomCode } from './codes.ts';
import type { Env } from './env.ts';
import { PublicRooms } from './publicRooms.ts';

export class Lobby extends DurableObject<Env> {
  private readonly rooms = new PublicRooms(newRoomCode);

  report(code: string, open: boolean, members: number): void {
    this.rooms.report(code, open, members, Date.now());
  }

  pick(): string {
    return this.rooms.pick(Date.now());
  }
}
