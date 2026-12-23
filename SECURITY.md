# Security

What there is to protect, what the game stores and talks to, and how each threat is answered.
Update it whenever any of these change (CLAUDE.md, section 4).

## What is stored

**On the server:** nothing lasting. There are no accounts and no database. An online player's
name, colour and seat token live in the room's memory only while it is open. Our code records
no IP addresses: Cloudflare's rate limiter counts connections per address for a minute (an
IPv6 address by its /64 block), and Cloudflare's per-request log is turned off. While people
play, each room logs once a minute, with numbers only and without its code: players, late
ticks, the round trips, the longest waits for a snapshot and the late key presses. Each
browser reports its round trip and longest wait with its ping.

**On a device** (`localStorage`, each read back is parsed and checked, never cast; a bad value
means the default):

| Key                  | What                                                        | Checked in               |
| -------------------- | ----------------------------------------------------------- | ------------------------ |
| `kavoom.settings.v1` | Language, players, keys, colours, match and sound settings  | `src/state/settings.js`  |
| `kavoom.stats.v1`    | Matches, wins and streaks on this device                    | `src/state/stats.js`     |
| `kavoom.session.v1`  | The online room and seat token to return to, for 10 minutes | `src/state/session.js`   |

The service worker (`public/sw.js`) keeps a copy of the game's own files in the cache
`kavoom-v1`, and nothing else; it saves a page only if it really is the game.

## Hosts

The game talks to no host but its own: pages, scripts, styles and fonts come from the site,
and online play is a WebSocket to the same address. The fonts are bundled (`@fontsource`),
not loaded from Google. The Content Security Policy (`shared/headers.js`) enforces it, and the
browser test fails if any request leaves the site. A new host needs a reason, a change to the
policy and a line here.

## Threats and what answers them

| Threat                                     | Answer                                                                                                                                      | Checked by                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Script injection (XSS)                     | Player text is rendered as React text; the policy allows only the site's own files and no inline code; Trusted Types allow only `/sw.js`    | worker test (headers), e2e (no violations)       |
| Fake names that imitate another player     | Names lose control, invisible and text-reordering characters and angle brackets; ten characters at most                                      | room test (`cleanName`)                          |
| Server files or source code read over HTTP | Cloudflare holds only the built `dist/`, so there is nothing else to read; anything that is not a file there is a 404                        | worker test (traversal, encoded paths)           |
| A forged or broken message from a client   | Every value checked against a closed list, every number clamped, waiting key presses capped at 20, unknown messages ignored; 2 KB and 200 messages a second per connection    | room and room host tests                         |
| A broken or hostile message from the server | Every message's shape is checked in the browser and a bad one is dropped                                                                    | protocol test (all of a real match's messages)   |
| Cheating from the browser                  | The server runs the game; the browser only sends left, right or straight                                                                    | room test (input values)                         |
| Guessing room codes                        | 30 room connections a minute per address; the host can lock the door                                                                        | worker test                                      |
| Taking over someone's seat                 | A seat comes back only with its random token, never sent in an address; the old connection then loses it                                    | room, room host and net tests                    |
| Another site using our rooms               | WebSockets only from the game's own origin                                                                                                  | worker test                                      |
| Exhausting the server                      | Every room is its own object, so one cannot slow another; 20 connections a room; silent connections cut after 75 seconds, idle lobby members after 30 minutes | room host test                 |
| One room's error taking the server down    | Errors are caught per message and per room; a failing room closes alone                                                                     | room host test                                   |
| Tampered saved data on a device            | Parsed and checked; a bad value means the default                                                                                          | settings, stats and session tests                |
| Another page (a sign-in wall) replacing the saved game | The service worker saves only a page that is the game                                                                                      | service worker test                              |
| A compromised dependency                   | Few runtime dependencies; no install scripts (`.npmrc`); `npm ci` from the lockfile; `npm audit` blocks high advisories in runtime ones     | repo test, CI                                    |
| A compromised workflow step                | Read-only permissions by default, `contents: write` only in the release job; checkouts keep no token                                           | repo test                                        |
| A forged release                           | Releases only from the Deploy workflow, once the live site serves the version; version, commit and date checked before any shell sees them    | changelog test                                   |

**Files a user downloads:** none. The game offers no file to download, so there are no CSV
cells or file names to make safe; if one is added, CLAUDE.md section 6 applies.

## Known limits, accepted

- The address comes from Cloudflare and cannot be forged, but its rate limiter counts per
  location and roughly, so a spread-out attacker gets more than 30 tries a minute.
- The free plan's daily allowance is shared by all rooms. Someone who keeps many rooms open
  could use it up; online play then stops until midnight UTC, at no cost, and one-device play
  goes on.
- A connection that reads slowly while still sending can make its own room run out of memory.
  Only that room closes.
- Rooms have no password: anyone with the code can join until the host locks the door. Public
  rooms (quick game) are open to anyone by design.
- Protection against large denial-of-service attacks depends on Cloudflare.
- Trusted Types work in Chromium-based browsers; Safari and Firefox ignore them and rely on
  the rest of the policy.

## Repository settings

Set by the owner on GitHub, from Settings of `matan0810/kavoom`: Dependabot alerts and
security updates, secret scanning with push protection, CodeQL default setup (Code security
and analysis); a ruleset blocking force pushes and deletion on `main` and `dev` (Rules,
Rulesets); read-only workflow permissions (Actions, General, Workflow permissions).

Secrets there: `CLOUDFLARE_API_TOKEN` (an account token that can change Workers only) and
`CLOUDFLARE_ACCOUNT_ID`, used by `deploy.yml` alone. The Worker itself has no secrets.

## Reporting a problem

Use the repository's Security tab (Report a vulnerability), not a public issue.
