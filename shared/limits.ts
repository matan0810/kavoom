// What the online server allows. Every number here has a test (SECURITY.md, "Threats").

export const LIMITS = {
  messageBytes: 2048, // one message from a browser; a longer one closes its connection
  messagesPerSecond: 200, // per connection; more closes it
  connectionsPerRoom: 20, // open WebSockets in one room, seated or not
  firstMessageMs: 10 * 1000, // a new connection must say what it wants within this
  silentMs: 75 * 1000, // nothing at all heard: the connection is dead (see ALIVE_EVERY_MS)
  idleLobbyMs: 30 * 60 * 1000, // a lobby where this player did nothing this long: disconnected
  reservationMs: 15 * 1000, // a fresh room code waits this long for its creator
};

// The browser says it is still there this often, also in a lobby. A hidden tab's timers may
// run only once a minute, which is why LIMITS.silentMs is longer than that.
export const ALIVE_EVERY_MS = 15 * 1000;
