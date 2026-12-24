# KAVOOM

A line game for the browser. Every player leaves a trail, and touching a trail or a wall
knocks you out. 2 to 6 players on one device or online, with bots, power-ups, Hebrew
and English.

**Play:** https://kavoom.mey-apps.workers.dev

## Run locally

Requires Node 22.18 or later.

```
npm install
npm run build      # React app -> dist/
npm run worker:dev # http://localhost:8080
npm run check      # types, lint, format and every unit test (builds the site first)
npm run format     # Prettier rewrites the files
npm run e2e        # browser smoke test; needs a prior build
npm run brand      # redraws the link card after a change to brand.json or its design
```

The browser side is a React app built with Vite. A Cloudflare Worker serves the built files
from `dist/` and runs the online rooms (WebSocket at `/ws`); `worker:dev` runs it in
Cloudflare's own runtime on your machine, with no account.

While working on the page, `npm run dev` gives instant reload on http://localhost:5173
(keep `npm run worker:dev` running beside it for online play).

## Branches and releases

| Branch | Role |
| --- | --- |
| `dev` | Day-to-day work. Lint, unit tests, browser tests and a production build run on every push. |
| `main` | What is live. Every push deploys to Cloudflare once the checks pass. |

How work and releases are done is in [CLAUDE.md](CLAUDE.md): `npm run bump`, a
`Release vX.Y.Z` commit, a fast-forward of `main`, and the Deploy workflow publishing the
GitHub release once the site serves the new version. The version
lives in `package.json` and is shown in the game menu.

**Open work and ideas** are the repository's
[open issues](https://github.com/matan0810/kavoom/issues).

## Deploy (Cloudflare, free)

`.github/workflows/deploy.yml` deploys `worker/wrangler.jsonc` on every push to `main`. It
needs two repository secrets (Settings, Secrets and variables, Actions):

| Secret | What |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | A Cloudflare account API token made from the "Edit Cloudflare Workers" card, named `kavoom` |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account id |

The free plan has daily allowances (`DESIGN.md`, section 10). Past them, online play stops until
midnight UTC while one-device play goes on.

**The old address**, https://kavoom.onrender.com, is a free Render service (`render.yaml`)
that only sends visitors on. When nobody uses it any more, delete the service on Render, and
`render.yaml`, `render/`, its test and the `start` script here.

## Keys (one device)

| Player | Left / Right |
| --- | --- |
| 1 | ← → |
| 2 | A D |
| 3 | J L |
| 4 | V N |
| 5 | 1 Q |
| 6 | 9 0 |

Any key can be rebound in the menu. Space pauses. Online: ← → or A D, and touch buttons
on phones.

## More

- [DESIGN.md](DESIGN.md): full game design
- [CHANGELOG.md](CHANGELOG.md): what changed in each version
- [SECURITY.md](SECURITY.md): what is stored, which hosts, threats and their answers
- [CLAUDE.md](CLAUDE.md): how work is done

## License

[MIT](LICENSE).

The Heebo and Secular One fonts ship with the game (`@fontsource`), under the SIL Open Font
License.
React and Vite are under the MIT license.
