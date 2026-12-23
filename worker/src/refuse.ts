// A browser cannot read why a WebSocket was refused, so the connection is opened, told the
// reason in the game's own words, and closed.
export function refuseSocket(code: 'busy'): Response {
  const { 0: client, 1: server } = new WebSocketPair();
  server.accept();
  server.send(JSON.stringify({ t: 'error', code }));
  server.close(1000);
  return new Response(null, { status: 101, webSocket: client });
}
