// Which public lobbies have a seat, for "quick game". Each public room reports itself when
// something changes and every REPORT_EVERY_MS, so the list lives in memory only: after a
// restart it fills again by itself, and a room that vanished drops out.

import { MAX_PLAYERS } from '../../shared/config.ts';

export const REPORT_EVERY_MS = 30_000;
const FORGET_AFTER_MS = 3 * REPORT_EVERY_MS;

interface Entry {
  members: number;
  at: number;
}

export class PublicRooms {
  private readonly rooms = new Map<string, Entry>();
  private readonly newCode: () => string;

  constructor(newCode: () => string) {
    this.newCode = newCode;
  }

  // open: a stranger can take a seat there right now.
  report(code: string, open: boolean, members: number, now: number): void {
    if (open) this.rooms.set(code, { members, at: now });
    else this.rooms.delete(code);
  }

  // The fullest lobby with a seat, or a new code. The seat is counted at once, so two
  // strangers who press together meet in the same room.
  pick(now: number): string {
    let best: string | null = null;
    let most = -1;
    for (const [code, room] of this.rooms) {
      if (now - room.at > FORGET_AFTER_MS) this.rooms.delete(code);
      else if (room.members < MAX_PLAYERS && room.members > most) {
        best = code;
        most = room.members;
      }
    }
    const code = best ?? this.newCode();
    this.rooms.set(code, { members: Math.max(0, most) + 1, at: now });
    return code;
  }
}
