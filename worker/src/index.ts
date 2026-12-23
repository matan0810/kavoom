// The Cloudflare Worker behind KAVOOM. The site's files in dist/ are served by Cloudflare
// itself (wrangler.jsonc, "assets") with the headers in dist/_headers; this code answers
// only /ws, /version, /healthz and whatever is not a file.
//
// A browser opens a room connection with /ws?room=, where room is "new", "quick" or a code.
// Its first message then says who is coming in; a seat's token is sent there and never in
// the address.

import { homepage, version } from '../../package.json';
import { securityHeaders } from '../../shared/headers.js';
import { addressKey } from './address.ts';
import { isRoomCode, newRoomCode } from './codes.ts';
import { lobby, type Env } from './env.ts';
import { refuseSocket } from './refuse.ts';

export { GameRoom } from './gameRoom.ts';
export { Lobby } from './lobby.ts';

const CODE_TRIES = 8;
const HEADERS = securityHeaders(new URL(homepage).host);

function answer(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...HEADERS, ...headers } });
}

// Only pages of this very site may use the rooms.
function ownOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin');
  try {
    return !!origin && new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function openSocket(request: Request, env: Env): Promise<Response> {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
    return answer(426, 'Expected a WebSocket');
  if (!ownOrigin(request)) return answer(403, 'Forbidden');
  const wanted = new URL(request.url).searchParams.get('room') ?? '';
  if (wanted !== 'new' && wanted !== 'quick' && !isRoomCode(wanted))
    return answer(400, 'Bad request');

  // Also what stops guessing room codes.
  const { success } = await env.JOIN_LIMITER.limit({
    key: addressKey(request.headers.get('CF-Connecting-IP')),
  });
  if (!success) return refuseSocket('busy');

  if (isRoomCode(wanted)) return env.ROOMS.getByName(wanted).fetch(request);

  const isPublic = wanted === 'quick';
  for (let i = 0; i < CODE_TRIES; i++) {
    const code = isPublic ? await lobby(env).pick() : newRoomCode();
    const room = env.ROOMS.getByName(code);
    if (await room.reserve(code, isPublic)) return room.fetch(request);
    if (isPublic) await lobby(env).report(code, false, 0);
  }
  return refuseSocket('busy');
}

export default {
  async fetch(request, env): Promise<Response> {
    try {
      const { pathname } = new URL(request.url);
      if (request.method !== 'GET' && request.method !== 'HEAD')
        return answer(405, 'Method not allowed');
      if (pathname === '/ws') return await openSocket(request, env);
      if (pathname === '/healthz') return answer(200, 'ok');
      // The running version: for the "newer version" notice and for the deploy workflow.
      if (pathname === '/version')
        return answer(200, JSON.stringify({ version }), {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        });
      return answer(404, 'Not found');
    } catch (e) {
      console.error(`request failed: ${e instanceof Error ? e.message : String(e)}`);
      return answer(500, 'Something went wrong');
    }
  },
} satisfies ExportedHandler<Env>;
