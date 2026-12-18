# WIT Minigames

Four browser minigames built with Phaser on Next.js for an NTU Women in Tech
welcome-week booth. Each one teaches a CS concept by making you play it, runs
a hard-capped ~60 second round, and posts a single comparable score to a
shared, Mongo-backed leaderboard.

| Game | Route | What you're actually doing |
| --- | --- | --- |
| Cache Money | `/cache-money` | Keep the right blocks loaded in a few cache lines before the program asks for them — a real cache's hit/miss logic, played against the clock. |
| Merge Conflict! | `/merge-conflict` | Pick the correct side of a merge conflict (or recognize neither side is right) before time runs out. |
| Big-O Race | `/big-o-race` | Predict which complexity class wins a race, then watch it run — no constant factors, so the asymptotically faster class always wins, at any input size. |
| Sort Rush | `/sort-rush` | Sort a face-down shelf by comparing and swapping, same as an algorithm would, racing a real sorting algorithm doing the same thing. |

## How it's built

- **Game logic is separated from rendering.** Each game's rules, scoring, and
  session state live in plain, synchronous TypeScript (`lib/games/<game>/logic.ts`,
  `session.ts`) with zero dependency on Phaser or the DOM — the Phaser scene
  (`scene.ts`) is a thin layer that just draws it. That's what makes 196 unit
  tests possible without a browser.
- **One registry, one source of truth.** `lib/games/registry.ts` is the only
  place a new game gets wired in — navigation, scene loading, and score
  validation all read from it, and each game is dynamically imported so Phaser
  is never part of the initial page load.
- **A booth gate, not a login.** `middleware.ts` locks every route (pages and
  API alike) behind a single shared code handed out at the booth — enough to
  stop a public URL's leaderboard from being filled from off-site, without
  pretending to be real authentication. It fails open in local dev and fails
  closed in production if the code env var is ever missing.
- **Shared leaderboard**, backed by MongoDB (`lib/scores/`), with per-game
  validation against the registry so a malformed or unknown game ID can't
  poison the board.

## Setup

```bash
yarn install
cp .env.example .env.local   # fill in MONGODB_URI; BOOTH_CODE can stay empty for local dev
yarn dev
```

## Testing

```bash
yarn test
```

196 tests covering game logic, scoring, session state, and the leaderboard —
no browser required.

## Build

```bash
yarn build
```
