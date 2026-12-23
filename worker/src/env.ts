import type { GameRoom } from './gameRoom.ts';
import type { Lobby } from './lobby.ts';

export interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
  LOBBY: DurableObjectNamespace<Lobby>;
  JOIN_LIMITER: RateLimit;
}

// The one Lobby object.
export const lobby = (env: Env) => env.LOBBY.getByName('public');
