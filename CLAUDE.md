# KAVOOM: working procedure

KAVOOM (the same name in Hebrew; repository `matan0810/kavoom`) is an original browser line
game: each player leaves a trail, and touching a trail or a wall knocks you out. Local play
for 2 to 6 on one device, online rooms on Cloudflare, bots, power-ups, Hebrew and English.
Live at the address in `homepage` in `package.json`.

This file is binding. Follow it on every task, in every session. Sections 1 to 12 are the
working method from `matan0810/project-template`, the same in every project; section 13 is
the only place for this project's own facts.

## 1. Ground rules

- The owner writes in Hebrew. Answer in Hebrew. Progress notes while working are short and
  in English, to save tokens; the report is in Hebrew.
- Everything in the repository is in English: docs, code comments, commit messages. The only
  Hebrew is interface text and user data.
- **Single source of truth.** Every fact lives in one place, and everywhere else links to it:
  planned work in the issues, the version in `package.json`, changes in `CHANGELOG.md`, rules
  and numbers in `DESIGN.md`, what is stored and which hosts are used in `SECURITY.md`. Never
  copy one into another. Shared values in code (a constant, a shape, a colour) are defined once
  and imported.
- **An exemption is written down** (the owner, 2026-12-25). A project that does not follow a rule of
  this standard says so in section 13, under "Exemptions from the standard": the rule, why, who
  decided and when. A rule neither followed nor listed there is a gap to close, not a choice.
- Keep it simple. A new feature earns a control only if it cannot be a default.
- **No cost unless the owner agrees.** No paid service or API without the owner's yes.
- `main` is production. **Nothing reaches `main` until the owner says to release**
  ("תעלה גרסה", "תמזג", "release", or the like). A request to fix or build something is not
  a request to release it.
- Never rewrite published history: no force push, no rebase of `dev` or `main`.
- No model names or IDs in commits, docs or code. No secrets in the repository.

## 2. Working with the owner

- **Decisions are the owner's.** Look, wording, scope and what counts as a feature: when a
  request leaves one of these open, ask before building. Offer two to four options with a
  recommendation, not a survey.
- **Ideas first, then building.** When asked for ideas (features, names, statistics, a logo),
  present a numbered list, each with what it is and why, checked against the real data where
  that applies, and build only what the owner picks.
- **Show, don't describe, a visual choice.** For a look decision, render the options and send
  screenshots before touching the product: always both a desktop (1280×800) and a phone
  (390px), and say in plain words what each picture shows.
- **One question at a time.** A question about a wording and a question about a release are
  asked apart: a yes to one is not a yes to the other.
- **Words that speak for the owner are the owner's:** the privacy page's above all. A change to
  it is shown word for word and approved before it ships, and every fact in it is checked
  against the code first (what is stored, where, for how long, what deletes it).
- **Check, then claim.** A number or a claim about the product is checked against the code
  or the data before it is said. **Say when you were wrong.** If a number, a claim or an
  earlier recommendation turns out wrong, say so plainly in the report and correct it.
- **The owner often works from a phone.** Instructions for them are steps in a browser
  (a settings page, a workflow run), with the exact link, never terminal commands.
- **Report** after every task, in Hebrew: what changed, how it was tested, what was not
  tested, what the owner must do by hand, and whether it is on `dev` or live. Never call
  something live without having checked the deploy.

## 3. Branches

| Branch         | Role                                                                             | Who writes                      |
| -------------- | -------------------------------------------------------------------------------- | ------------------------------- |
| `dev`          | Integration. Every task lands here. CI runs every check on every push.           | Claude                          |
| `main`     | Production. Every push deploys and, with a new version, tags a release.          | Claude, only on a release order |
| `dependabot/*` | Dependency updates.                                                              | Dependabot                      |
| other          | A session's own working branch. Fast-forwarded into `dev`; otherwise disposable. | Claude                          |

`main` is always an ancestor of `dev`: work flows `dev` → `main` by fast-forward only.

Start every session with:

```
git fetch origin dev main
git checkout dev                 # or the session's working branch, reset to origin/dev
git pull --ff-only origin dev
git log --oneline -5 origin/main
git log --oneline origin/main..origin/dev   # what is waiting for the next release
```

If `main` has commits that `dev` lacks, stop and tell the owner.

## 4. Doing a task

1. **Understand.** Restate the request in one or two lines; ask if it is the owner's call
   (section 2).
2. **Plan.** For anything bigger than a small fix, outline the change and the files it
   touches. Update `DESIGN.md` when a rule, number or behaviour changes.
3. **Build** on `dev` (or a working branch based on it), in small commits that each leave
   the checks green.
4. **Test.** All of these, every time:
   - `npm run check` passes (types, lint, format, unit tests).
   - New logic gets a unit test next to it. Logic that reads real data is tested against
     the real data, not only against a sample.
   - A bug fix starts with a test that fails without the fix.
   - Any UI change is checked in a real browser: `npm run build && npm run e2e` (extend the
     smoke test for new screens and flows), and screenshots are looked at: desktop 1280×800
     and a 390px phone, every language, no page errors, no sideways scroll.
   - Speed is measured, not assumed: a change made for speed, or one that may cost it, is
     measured before and after on a slow connection. An "optimisation" that splits files can
     easily make the first screen slower.
   - Browser tests wait for a condition, never for a fixed time, and fail in seconds, not
     after a long default timeout.
5. **Record.** A line under `## [Unreleased]` in `CHANGELOG.md` for every change a user or
   the owner would notice (Added, Changed, Fixed, Removed, Security). Update `README.md` when
   setup, commands or layout change, `SECURITY.md` when what is stored or which hosts are
   used changes.
6. **Push to `dev`.** From a working branch: push it, then `git push origin HEAD:dev`
   (a fast-forward; if `dev` moved, merge `origin/dev` first).
7. **Check CI on `dev`**, fix it if it fails, then report (section 2).

### Deferred work and ideas

Postponed work and ideas are GitHub issues, not TODO comments or lists in docs: one issue
per topic, with what was found and the options. Close it when the work ships, with the
version.

**Before opening an issue, read the open ones.** A topic that touches an existing issue goes
there, as a section or a comment, never as a new one (the owner, 2026-12-18); a new issue is
only for a topic no open issue covers.

### Definition of done

Checks green, browser checked when the UI changed, CHANGELOG updated, pushed to `dev`, CI on
`dev` green, owner told.

### Commits

- Imperative subject under 72 characters: `Add room passwords`, `Fix menu on phones`.
- A blank line and a short body when the reason is not obvious.
- One topic per commit. Release commits are exactly `Release vX.Y.Z`.

## 5. Code

- TypeScript in strict mode. No `any`, no non-null assertions, no casts of outside data:
  everything from outside (files, storage, addresses, the network, the user) is parsed and
  checked, and a bad value falls back to a safe default.
- Code layout is whatever Prettier produces. Comments say why, not what.
- Logic lives in plain modules with no UI (pure, testable); components only display.
  One component per file, named like the file; split one that grows past about 150 lines.
- Styles use shared design tokens and logical properties (`inline-start`, not `left`), so
  right-to-left works without special cases.
- Every text a user reads is in the strings file, in every language; a test checks that
  each language has every key.
- **Light and dark, in every project** (the owner, 2026-12-18): the site follows the device
  until the visitor chooses in the settings, and the choice then wins. Every colour is a token
  with a value in both themes (`src/styles/global.css`).
- **Every name saved on the device starts with the repository's name** (`src/saved.ts`): all the
  owner's sites share one origin, and so one storage. A renamed key loses what people saved, so
  it never changes without code that moves the old value.
- Accessible by default: real `<button>`s and `<a>`s, a visible label or an `aria-label`,
  every screen has its own address. The browser test runs axe-core on every screen, in both
  themes; a new screen is added to its list (`tests/e2e/steps/screens.mjs`).
- **What can be pressed looks it and answers** (the owner, 2026-12-25): with a mouse and with a
  finger alike, at once, and quietly. One way of showing it across the whole site, light movement
  where it fits the site and none for those who ask their device for less, and nothing that can be done or
  learned only with a mouse. How it looks in this project is in `DESIGN.md`, section 2.
- **A picture that answers a drag is not dragged away** (the owner, 2026-12-25), and only such a one:
  something the visitor turns, swipes, moves or draws on. The browser's own drag of a picture or a
  link carries out a ghost of it instead, so both the picture and any link around it get
  `draggable={false}`, and a browser test drags it, also while it is still moving. Every other picture and
  link keeps the browser's own ways: saving, copying, dragging to another tab.
- A screen that fails says so and offers a way back (`ErrorBoundary`), never a blank page.
- No new runtime dependency without a reason in the commit body.
- **About, in every project** (the owner, 2026-12-25; `src/pages/About.tsx`, `#/about`): what the
  site is in one sentence, its version, privacy, and credit to whoever's pictures, sounds or data it
  uses. No list of what is new and no contact row. It opens to anyone, signed in or
  not. It speaks for the owner, so its words are approved before they ship (section 2).
- **How to play, or how to use: a decision to take in every project** (the owner, 2026-12-25). Ask
  once the main screens stand, with a recommendation: a page of its own, or nothing. A page is worth
  it when there are rules, stages or words a new person cannot learn from the screens. Then it is
  `#/how-to-play` (or `#/how-to-use`): up to five short steps, each leading to its screen, then the rules, then
  questions that open on a tap; every fact in it checked against the code, and linked from the menu,
  just above the settings. Record the answer, a "no" too, in `DESIGN.md`, section 3.
- **A first-visit guide is optional,** a separate thing from that page: it points at the controls
  themselves, and is built only when the owner wants one. Where there is one: a few steps, only what a new user would not find alone, each pointing at the real
  control; skippable, shown once, reopened from the settings, with its own address. A big
  feature that is not obvious gets a step when it ships; small ones never do.
- **Taking the data home, in every project that keeps people's data** (the owner, 2026-12-25): a
  visible "Download the data" offers two files, a spreadsheet (`.xlsx`: a table on each sheet, headings
  that stay in sight, right to left in Hebrew) and JSON (the same data, for a backup or another
  program). Both are made on the device, from one checked shape, and hold only what that person may
  see at that moment, by names and never by ids. The file is named after its content and the day.
  Text is written as text, so nothing typed becomes a formula. The working example is
  `src/download/` in `matan0810/family-bingo`, which needs no library.
- **Brand and link card, in every project.** A name, a mark and a tagline go wherever the
  site's address travels: the tab's title, the favicon, the home-screen icons and the web
  manifest, and a link card of 1200 × 630 that chats (WhatsApp, Telegram) show, through Open
  Graph and Twitter tags with the card's address absolute. Each fact lives once: the name
  and tagline in `brand.json`, the colours in the design tokens, the address in
  `package.json`'s homepage, the mark in `public/favicon.svg`. `node scripts/brand.ts` draws
  the files, which are committed; a unit test fails when they are missing or stale, and the
  browser test checks the tags and that the card is served. The name and the mark are the
  owner's choice (section 2: options rendered and shown before building).

## 6. Security baseline

- Text from data or users is rendered as text, never as HTML.
- A Content Security Policy allows only the project's own files: no inline scripts, no
  outside hosts unless listed in `SECURITY.md` with a reason.
- Every value from a client is checked against a closed list; every length and number is
  capped. Every admin endpoint checks authorization first and has a test that it refuses.
- Files a user downloads are safe: CSV cells that start like a formula are escaped; file
  names cannot climb folders or hide their type.
- Secrets live in the hosting platform's secret store, never in the repository.
- **Real people's data and production's keys stay out of tests and out of the repository.** CI
  holds no key to a live server or database and does not depend on one: tests run on invented
  data of the same structure, and on a local copy of the server. A file the owner shares that
  names a person is never committed or published.
- **Sign-in is one method on every site** (the owner, 2026-12-20): Google through the site's
  own Worker, as `SERVER.md`, part 2, "Sign-in" sets out: the code flow with PKCE, a one-time
  code home (never a token in an address), every hash keyed by the Worker's pepper, no name or
  email kept, deletion on time and on request, a link to the shared privacy page (a large site has its own). A site with no accounts has no
  sign-in; none invents another.
- Supply chain: `ignore-scripts=true` in `.npmrc`, `npm ci` from the lockfile, `npm audit`
  blocks high advisories in runtime dependencies.
- CI: read-only permissions by default, more only for the job that needs it; checkouts do
  not keep the token (`persist-credentials: false`); no untrusted text in shell commands.
- `SECURITY.md` keeps the threat model: each threat, its answer and the test that proves it,
  plus the known limits that were accepted.

### Privacy protocol

You are NOT a privacy advisor. Never give legal opinions, never decide whether a change "needs to be mentioned" in the privacy policy, and never draft privacy policy wording or edit `privacy.html` on your own.

The shared policy (`matan0810.github.io/privacy.html`) already covers general server data (keyed Google ID hash, hashed session token, created/last-used dates, normal user-created app content, ≤1-day hashed IP, ≤7-day IP-free logs, deletion of unused accounts, 30-day Cloudflare backups) and local device storage (UI preferences, sign-in state, drafts, offline cache). Its text comes from the owner and goes in word for word; a sentence that does not match the code is reported with the code's facts, not rewritten.

**Unused accounts:** the standard is 8 years (the template's `SERVER.md`, "Sign-in"; the owner, 2026-12-26). The page's general part says 24 months, and changes only when Douze, Family bingo and Pantheon all keep 8.

**Ignore (do not flag):** new `localStorage`/`sessionStorage` UI preferences/drafts/cache, anonymous aggregate counters (no user/IP link), new views/stats over data already visible to the same group, normal non-sensitive user-created game fields, or shorter retention.

**Stop and surface a factual brief (no opinions/wording) before implementing or releasing any change that:**

1. Stores a new category of personal data (email, phone, real name, photos/uploads, push tokens, device/error reports, raw IP) or extends retention.
2. Changes what is kept, anonymized, or deleted on account deletion, or changes links/placement of the privacy policy near sign-in or home footer.
3. Sends user data to or loads runtime assets from a new third party (analytics, error tracker, AI API, email/push, external font/CDN, new host/DB).
4. Changes visibility (private/group → public, admin inspection UI) or stores data about people who didn't sign up, beyond a nickname a group's manager adds (approved as the standard by the owner, 2026-12-26; a site's part of the page has to say so before it ships).
5. Adds tracking cookies/storage, ads/payments, sensitive data, or features aimed at children under 13.

**Format when flagging:** list only facts from code — (a) exact data/fields touched, (b) retention/TTL, (c) who can see it, (d) what happens on account deletion, (e) open questions for privacy review.

## 7. What CI runs

One reusable workflow, `.github/workflows/checks.yml`, called on every push to `dev` (and
working branches), every pull request, and again on `main` before a deploy, so `dev` and
production can never drift apart. A new check belongs there.

| Job                                 | What it proves                                                             |
| ----------------------------------- | -------------------------------------------------------------------------- |
| Lint, format, audit, unit tests     | `npm audit --omit=dev --audit-level=high`, `npm run check`                 |
| Browser tests                       | `npm run e2e`: desktop and phone, every language, online, offline          |
| Build the way the deploy does       | `npm run build` and `wrangler deploy --dry-run`                            |

## 8. Versions

Semantic versioning, `MAJOR.MINOR.PATCH`:

| Bump    | When                                              |
| ------- | ------------------------------------------------- |
| `patch` | Fixes only, or new data                           |
| `minor` | Anything new or changed that users notice         |
| `major` | A break with the past (old addresses, saved data) |

**The bump is the owner's call.** Propose one by the table and say why; what the owner says
wins, and an order that names a bump ("תעלה פאץ׳") is followed without arguing.

The version lives in `package.json` and `package-lock.json`, kept in step by `npm run bump`
and checked by a test, and is shown in the interface.

## 9. Releasing (only on the owner's order)

A release is a push to `main` whose version has no tag yet. After the deploy, the deploy
workflow tags the commit `vX.Y.Z` and publishes a GitHub release with the version's
CHANGELOG section. Tags are created only by that workflow; never push one by hand.

**Before:** CI on `dev` is green; `## [Unreleased]` describes everything in
`git log origin/main..origin/dev`, plus any lines marked live without a version (if it
is empty there is nothing to release: say so); pick the bump by section 8 and tell the owner
which one and why.

**Release:**

```
npm run bump -- patch|minor|major     # version files + CHANGELOG section dated today
npm run check
git commit -am "Release vX.Y.Z"
git push origin HEAD:dev              # wait for CI on dev to pass
git push origin dev:main          # must fast-forward; if refused, stop and report
```

**After:** the deploy run passed every job; the releases page shows `vX.Y.Z` as latest; the
live interface shows `vX.Y.Z` (ask the owner if the session cannot reach it); tell the owner
the version, the release link, what is in it and what to check by hand.

**Without a version.** Docs, workflows and tooling reach `main` without a bump, on the
owner's order: fast-forward and skip `npm run bump`. If the owner wants a change users see to
go live without a version, mark its CHANGELOG line
`_(Live since YYYY-MM-DD, published without a version at the owner's request.)_`; it stays
under Unreleased until the next release, where `npm run bump` drops the mark. So the
CHANGELOG alone always tells what is live.

## 10. Something is wrong in production

- _How it is found:_ `.github/workflows/uptime.yml` checks the site and the server once a week, or when run by
  hand from the Actions tab, and opens an issue labelled `site-down`; the next check that finds
  all well closes it.
- _Rollback first:_ the owner re-runs the deploy of the previous release from the Actions
  tab (or the host's rollback), from a phone.
- _Hotfix:_ fix on `dev` with a test that reproduces the bug, a `Fixed` line in the
  CHANGELOG, then ask the owner for a `patch` release.
- _Undo a release:_ `git revert` on `dev`, then a `patch` release. Never reset or
  force-push.

## 11. Dependency updates

Dependabot opens at most two grouped pull requests a month against `dev` (npm, GitHub
Actions). Security updates target the default branch: never merge them from GitHub; merge
into `dev` locally like any update. For each: read its changelog, merge into `dev`, run
`npm run check` and `npm run e2e`, push, note it in the CHANGELOG if users notice. An update
that breaks the build gets an `ignore` in `dependabot.yml` with the reason, and the owner is
told. Tools pinned to the cloud sessions' versions (Playwright) are never upgraded alone.

## 12. The documents

| File           | Holds                                                       |
| -------------- | ----------------------------------------------------------- |
| `CLAUDE.md`    | How work is done (this file)                                |
| `README.md`    | What it is, how to run it, the layout; links to open issues |
| `DESIGN.md`    | Rules, numbers and behaviour: what the product does and why |
| `CHANGELOG.md` | Every change users notice, by version                       |
| `SECURITY.md`  | What is stored, which hosts, threats and answers, settings  |
| `SERVER.md`    | For a project with a server: the platform, identity, access |

## 13. This project

- **Stack:** React 19, Vite and TypeScript, which Node runs as it is (tests, scripts), so only
  syntax that can be stripped is allowed. Three type checks: `tsconfig.json` (browser, shared
  code, scripts), `worker/tsconfig.json` and `tests/tsconfig.json`. Still JavaScript, because it is served or
  run without a build: `public/sw.js`, the browser test. ESLint and
  Prettier, `node:test` for unit tests, Playwright (Chromium) for the browser test. Node 22
  (`.nvmrc`). Runtime dependencies: react, react-dom and the two `@fontsource` fonts.
- **Hosting:** one Cloudflare Worker on the free plan (`worker/wrangler.jsonc`), by the
  template's `SERVER.md`. Cloudflare serves the built site from `dist/`; each online room is a
  Durable Object that lives in memory only. `deploy.yml` deploys every push to `main` after the
  checks, waits until the site serves the new version, then tags the release. It needs the
  repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Rollback (section 10)
  is the Cloudflare dashboard: Workers, kavoom, Deployments, roll back. The game's address is
  `homepage` in `package.json`, and nowhere else in the code.
- **Commands:** `npm run dev` (Vite with instant reload; run `npm run worker:dev` beside it for
  online rooms), `npm run build`, `npm run worker:dev` (the built site and the rooms in
  Cloudflare's runtime on http://localhost:8080), `npm run check`, `npm run format`, `npm run build && npm run e2e`,
  `npm run brand` (redraws the link card), `npm run bump -- patch|minor|major`.
- **Layout:**

  ```
  index.html, vite.config.ts   Vite entry page and build settings (the version comes from package.json)
  brand.json                   the name, slogan and description a chat shows for a link
  public/                      copied as they are: favicon.svg, icons/, manifest.webmanifest, sw.js,
                               link-card-*.jpg (drawn by `npm run brand`)
  shared/config.ts             constants: arena, physics, palette, power-ups
  shared/protocol.ts           the online wire format: server encodes, browser decodes and checks
  shared/limits.ts             the online server's limits
  shared/headers.ts            security headers, for the site's files and the Worker
  shared/sim/                  pure simulation (no DOM, no timers): round, grid, bot, match, motion
  src/main.tsx, src/App.tsx    React entry and top component
  src/engine/                  no React: game.ts (match state machine), renderer.ts, input.ts,
                               audio.ts, net.ts, backButton.ts, prediction.ts, haptics.ts
  src/state/, src/hooks/       saved settings, record and seat, and hooks to the engine
  src/i18n/strings.ts          Hebrew and English strings
  src/components/              ui/ (shared controls), menu/, game/, SettingsDialog, RulesDialog
  src/styles/                  base.css, menu.css, game.css (tokens on :root, logical properties)
  worker/wrangler.jsonc        the Worker's settings: files, rooms, rate limit
  worker/src/index.ts          /ws, /version, /healthz; sends a connection to its room
  worker/src/gameRoom.ts       Durable Object of one room: WebSockets and timer, handed to
  worker/src/roomHost.ts       its connections, clock and limits (no Workers API, unit tested)
  worker/src/room.ts           the room itself: lobby, match, broadcast (unit tested)
  worker/src/lobby.ts          Durable Object for quick game, over publicRooms.ts
  scripts/                     changelog.ts (tested helpers), bump.ts, release-plan.ts,
                               brandCard.ts (the link card and its tags), brand.ts,
                               release-history.json (past releases and their commits)
  tests/                       node --test, with helpers.ts; tests/e2e/ the browser test
  .github/                     checks.yml, ci.yml, deploy.yml, dependabot.yml
  ```

- **Rules only this project has:**
  - `shared/sim/` stays free of DOM and timers: the same code runs the local game, the menu
    demo and the online server. `src/engine/` stays free of React: components only read
    `game.ui` (through `useGameUi`) and call engine methods.
  - Online, the server is the only referee; the browser sends input and draws what it is
    told, predicting heads only for display (`DESIGN.md`, section 10).
  - Cloudflare serves whatever the build puts in `dist/`, so nothing private may go into
    `public/`. Any change to `shared/limits.ts` or `shared/headers.ts` gets a `Security` line
    in the CHANGELOG and an update to `SECURITY.md`.
  - Durable Objects keep rooms in memory and store nothing. Files that import
    `cloudflare:workers` stay thin; logic goes in modules Node can test.
  - In components the `style` prop is fine (React sets it through the DOM, which the policy
    allows); `index.html` has no inline script or style.
  - Cloud sessions may not reach the live site, and cannot push tags; the owner confirms the live
    version.
- **Exemptions from the standard** (section 1):
  - _Every screen has its own address_: the game is one screen whose menu and match are states,
    and a room's code leaves the address once joined (the device remembers the seat instead). An
    invite link carries the code.
- **Not relevant here, as the project has none:** accounts, a database, people's data to
  download, pictures that answer a drag. The parts of the standard about them do not apply.
- **Where KAVOOM is behind the standard:** the open issue "Close the gaps with the project
  standard". Until it is closed, files the standard names and that are missing here
  (`ErrorBoundary`, `uptime.yml`, `scripts/size.ts`) are gaps, not mistakes in this file.
