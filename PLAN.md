# WIT Minigames: Build Plan

This is the plan we stick to for the NTU Women in Tech welcome week booth. It covers what we are
building, how the code is organised, the rules every contributor follows, and the order we build in.
If a decision is not written here, prefer the smallest thing that works and add a line to this file.

The research that produced the game shortlist lives in `docs/wit-booth-minigames-report.md`. The
shortlist itself lives in `docs/selected-minigames.txt`.

---

## 1. What we are building

A Next.js app that hosts four browser minigames, each on its own App Router page, played on laptops
at the booth. Every game is a Phaser scene drawn with coloured rectangles and text, runs a hard
capped round of roughly sixty seconds, and produces a single comparable number at the end that is
posted to a shared scores API.

| Game | Route | Core loop |
| --- | --- | --- |
| Cache Money | `/cache-money` | Load the right blocks into three cache lines before the program asks for them. |
| Merge Conflict! | `/merge-conflict` | Pick the correct side of a merge conflict against the clock. |
| Big-O Race | `/big-o-race` | Predict which complexity class wins a race, then watch it run. |
| Sort Rush | `/sort-rush` | Sort a face down shelf in fewer operations than the algorithm racing you. |

Kashvi is building a fifth game, Pattern Slice (the Fruit Ninja style slicing game, concept 3 in the
report), on `/pattern-slice`. It is a peer of the four above and obeys the same rules. Nothing in
this plan is blocked on it, and it is not blocked on anything here beyond the shared kit in
milestone M0.

## 2. Scope and non-goals

In scope right now:

- Game rules, game state, and win and lose conditions for all four games.
- Phaser scenes that render that state using rectangles, circles, lines, and text.
- The scores API, its storage abstraction, and both the in-memory and MongoDB Atlas implementations.
- The look of the site and of the screens inside it. See section 4.4.
- One runnable check per non-trivial logic module.

Explicitly not in scope, and not to be added by anyone without asking first:

- Sprites, spritesheets, images, and audio. Primitives only for now. A CC0 tile pack sits unused in
  `public/assets/` and nothing loads it yet. Fonts are no longer on this list: two are loaded through
  `next/font`, which self hosts them, so they cost no third party request at runtime.
- GSAP and Framer Motion. Both are on the roadmap for the polish pass and neither gets installed
  until there is a specific animation that Phaser tweens cannot do.
- Authentication. The shared code gate is built and is not authentication: there is no user, the
  cookie is the code itself, and anyone holding the code is treated as us. It lives in
  `middleware.ts`, so every route is behind it by existing rather than by remembering to add a check,
  and `/api/scores` answers 401 rather than redirecting, since a redirected POST returns a success
  status and a page of HTML that a script would read as the score having been accepted. The code is
  set as an environment variable in Vercel's dashboard and the cookie is a session cookie, so a booth
  laptop asks again after the browser closes. See `docs/deploying.md`. Clerk replaces those three
  files if this ever outgrows a booth, and until then nothing else should start carrying a user, a
  session, or an owner field in anticipation.
- A second database, a cache layer, or an ORM. MongoDB Atlas is the only data store in this project,
  and the driver is the only thing that talks to it. See section 8.
- Attract screens, kiosk mode, the projected `/board` route, and offline resilience. All of these are
  real booth requirements from the report appendix, and all of them are cheaper to build once the
  games exist. The leaderboard on `/` is built and is no longer on this list.

## 3. Technology decisions

| Choice | Version | Why |
| --- | --- | --- |
| Next.js | 16.2.12 (already installed) | App Router, route handlers, one deployment target. |
| React | 19.2.4 (already installed) | Comes with Next 16. |
| TypeScript | 5.9.x (already installed) | Strict mode is already on and stays on. |
| Tailwind CSS | v4 (already installed) | Tokens live in `@theme` in `globals.css`, and the repeated chrome is plain CSS classes there rather than utility soup in the markup. |
| Phaser | pin `3.90.0` | See the note below. |
| Test runner | `node --test`, no package | Node 24 runs `.ts` files directly. Zero dependencies, zero config. |
| Database | MongoDB Atlas, free M0 cluster | The only data store. Free forever, no card required, and it is what we already know. |
| Driver | `mongodb`, the official Node driver | No Mongoose and no ORM. Two collections and four queries do not need a schema layer. |
| Hosting | Vercel, hobby tier | It is the Next.js deployment target, it is free, and it needs no configuration beyond an environment variable. |

**On Phaser 3 rather than Phaser 4.** Phaser 4 is the current release and its renderer is better, but
essentially every tutorial, forum answer, and example on `labs.phaser.io` targets Phaser 3, and this
project has a beginner-friendly onboarding requirement that matters more than renderer performance
for games made of rectangles. We pin `phaser@3.90.0`. If you would rather be on 4.x, say so before
M0 lands, because the scene API differences are cheap to absorb now and annoying to absorb later.

Install with `yarn add phaser@3.90.0`.

## 4. Architecture

### 4.1 Directory layout

```
app/
  layout.tsx                     root layout, renders <Nav />
  page.tsx                       the arcade floor: hero, walkable room, name, leaderboard
  cache-money/page.tsx           one page per game, each ~5 lines
  merge-conflict/page.tsx
  big-o-race/page.tsx
  sort-rush/page.tsx
  api/scores/route.ts            GET and POST handlers, thin
components/
  Nav.tsx                        the top bar, built from the registry
  ArcadeCabinet.tsx              the marquee, screen and control deck a game page is played in
  Lobby.tsx                      'use client', owns the walkable room and turns a machine into a route
  GameCanvas.tsx                 'use client', owns the Phaser lifecycle for every game
  Leaderboard.tsx                'use client', the board and its refresh timer
  NameForm.tsx                   'use client', stores the player name on this laptop
lib/
  games/
    registry.ts                  game id -> title, route, scene loader
    palette.ts                   what every colour on a screen means, and the only place they live
    lobby/                       the walkable arcade room, which navigates rather than scores
    round.ts                     shared headless round clock
    types.ts                     GameResult and the shared core contract
    cache-money/
      config.ts                  every tunable number and colour for this game
      logic.ts                   pure rules, no Phaser
      session.ts                 the rules screen and countdown in front of the round
      scene.ts                   Phaser scene, drawing only
    merge-conflict/              same three files
    big-o-race/
    sort-rush/
      trace.ts                   each opponent's whole run, computed before the round starts
      session.ts                 sequences the three rounds and the pause between them
      config.ts                  plus the three files above
      logic.ts
      scene.ts
  phaser/
    createGame.ts                shared Phaser.Game config factory
  db/
    mongo.ts                     cached MongoClient, the only file that opens a connection
  player/
    name.ts                      the one localStorage key holding who is playing, browser only
  scores/
    types.ts                     ScoreEntry, ScoreSubmission
    store.ts                     ScoreStore port plus MemoryScoreStore adapter
    mongoStore.ts                MongoScoreStore adapter, the production one
    leaderboard.ts               pure shaping of stored scores into per game boards
    service.ts                   ScoreService, validation, ranking, and the leaderboard
    instance.ts                  composition root, picks the adapter
  http/
    respond.ts                   json, badRequest, and friends for route handlers
utils/
  rng.ts                         seeded random and the shuffle built on it
tests/                           every check in the project, mirroring the tree it exercises
  games/cache-money/logic.test.ts
  games/cache-money/session.test.ts
  games/merge-conflict/logic.test.ts
  games/sort-rush/logic.test.ts
  games/sort-rush/session.test.ts
  games/sort-rush/trace.test.ts
  scores/service.test.ts
  scores/leaderboard.test.ts
  utils/rng.test.ts              checks for utils/rng.ts
docs/
  wit-booth-minigames-report.md  research, do not edit
  selected-minigames.txt         shortlist, do not edit
```

`lib/` holds anything that knows about our domain. `utils/` holds generic helpers that would make
sense in any project and know nothing about games or scores. `components/` holds React. If a helper
is used by exactly one game, it lives in that game's folder, not in `utils/`.

`shuffle` sits in `utils/rng.ts` beside the generator rather than in a `collections.ts` of its own,
because it takes a generator as an argument and one function does not earn a second file. Add that
file when there is a second generic helper wanting it.

### 4.2 The one rule that matters

**No game logic file may import Phaser, touch the DOM, read the clock, or generate unseeded
randomness.**

Every game splits into two halves:

- `logic.ts` exports a plain TypeScript class that holds the entire game state. It is constructed
  with a config object and a seeded random number generator. It advances only when someone calls
  `update(deltaMs)`, and it changes only when someone calls a named input method such as
  `placeJar(slot)` or `chooseSide('left')`. It exposes a readonly view of its state and a
  `result(): GameResult` method. It has no idea a screen exists.
- `scene.ts` exports a Phaser scene that constructs the core, forwards pointer input into the core's
  input methods, calls `update(delta)` once per frame, reads the state back, and draws rectangles.
  It contains no rules. If you find yourself writing an `if` about game rules inside a scene, that
  `if` belongs in `logic.ts`.

This is not architecture for its own sake. It buys two specific things:

1. Every rule in the project is testable with a plain assert and no browser.
2. When Saba does the frontend pass and rewrites every scene, no rule changes and nothing breaks.

### 4.3 How a game gets on screen

`components/GameCanvas.tsx` is the only file in the project that imports Phaser, and it does so
inside a `useEffect` with a dynamic `await import('phaser')`. That keeps Phaser out of the server
bundle entirely without needing `next/dynamic` or `ssr: false` anywhere, because nothing Phaser
touches ever runs during rendering.

The flow is:

1. `app/cache-money/page.tsx` is a server component. It renders `<GameCanvas gameId="cache-money" />`
   and nothing else.
2. `GameCanvas` looks the id up in `lib/games/registry.ts`, which maps it to a scene loader written
   as a literal thunk, for example `() => import('./cache-money/scene.ts')`. Literal thunks are what
   let the bundler code split each game into its own chunk.
3. `GameCanvas` creates the Phaser game via `lib/phaser/createGame.ts`, passing an `onFinish`
   callback down through the scene's init data.
4. When the round ends, the scene calls `onFinish(core.result())`. `GameCanvas` posts that result to
   `/api/scores`. The scene never speaks HTTP and the core never knows the network exists.
5. On unmount, `GameCanvas` calls `game.destroy(true)`. React strict mode double-mounts in
   development, so this cleanup is not optional and M0 must prove it works.

### 4.4 The look

Pink pixel cyberpunk: a near black plum ground, a perspective grid, a faint scanline wash, hard
bordered panels with solid drop shadows, and neon type. The whole thing is painted with CSS gradients
and borders rather than images, so it costs no download and stays sharp at any size. Two type faces,
both self hosted through `next/font`: Press Start 2P for headings, labels and buttons, and IBM Plex
Mono for anything a person actually has to read. A pixel face is unreadable in a paragraph, so it is
never used in one.

The site is arranged as an arcade. `/` is the floor, with a walkable room in `lib/games/lobby/`, and
each game route is one machine: `components/ArcadeCabinet.tsx` gives it a marquee, a screen and a
control deck, which is why a game page is five lines and why the four cannot drift apart.

**The shell and the screens are deliberately opposite.** The site owns magenta. If the screens used
it too, the thing a player is meant to be looking at would be the same colour as the furniture around
it, so the screens are built on the other side of the wheel: a cooler teal ground with cyan, lime,
gold and violet on top. The result reads as a lit screen set into a pink machine.

That palette lives in `lib/games/palette.ts` and its names say what a colour means rather than what
it looks like. `MEANING.interface` is something the player operates, `MEANING.good` is the player and
anything that went right, `MEANING.focus` is what is selected or being asked about, `MEANING.rival`
is the machine being raced, and `MEANING.bad` is a failure and nothing else. A scene asking for a
meaning rather than for a colour is what keeps four games in one visual language, and it makes a
retune one edit instead of four. `IDENTITY` is separate and holds the five colours that only have to
be told apart from one another.

Two rules hold everywhere. Colour is never the only thing carrying a meaning, because a booth queue
will contain somebody who cannot tell two of these apart, so anything said in colour is also said by
a position, a shape or a word. And every control is at least forty eight pixels tall, because this is
played standing up, in a queue, on a stranger's trackpad.

Known gap: Cache Money still tells its blocks apart by colour alone. It needs a letter or a shape on
each block before booth day.

## 5. Engineering practices

These are the practices we actually enforce in review, in the order they come up most.

**Build the walking skeleton first.** M0 wires the thinnest possible end to end path: a page, a
canvas, a scene that ends after three seconds, a posted score, a stored score, a read back score.
Nothing else starts until that path is green.

**Grow the design from the outside in.** Start from what the player does, write the scene call you
wish existed, then make the core satisfy it. Do not design the core's internals in advance.

**Ports and adapters at every boundary you do not own.** Right now that is exactly one boundary,
score storage. `ScoreStore` is the port, `MongoScoreStore` and `MemoryScoreStore` are its adapters,
and `ScoreService` depends on the port and never on either adapter. There is exactly one port because
there is exactly one external boundary. Do not add a second port until there is a second boundary.

**No interface with one implementation, except at a boundary.** `ScoreStore` earns its interface
because a second implementation is a known, dated future need. A `IGameCore` interface for five
classes that already share a shape by convention does not. Use a shared type in `lib/games/types.ts`
and move on.

**Tell, don't ask.** `core.placeJar(2)` rather than reading the cache array out of the core, deciding
in the scene whether the placement is legal, and writing it back. The core owns its invariants.

**One runnable check per non-trivial logic file.** Non-trivial means it has a branch, a loop, or an
arithmetic rule someone could get wrong.

Every check in the project lives under `tests/`, in a path mirroring the file it exercises, so
`lib/games/merge-conflict/logic.ts` is checked by `tests/games/merge-conflict/logic.test.ts`. One
folder holds every check, which means the whole suite can be read, moved, or excluded from a build
without hunting through the source tree, and a game's folder holds only the game.

Checks use `node:test` and `node:assert/strict` and import what they exercise relatively with an
explicit `.ts` extension, because Node's test runner cannot resolve the `@/` alias. Run everything
with `yarn test`. There are no fixtures, no mocking library, and no per-function test suites. The
bar is: if the rule breaks, does exactly one check fail and say so. Trivial one line helpers get no
test.

**Two syntax rules that the toolchain forces on us.** Both were found by running the build and the
checks rather than by reading, and both will bite every game, so they are written down here rather
than rediscovered five times.

- **No TypeScript parameter properties.** `constructor(private readonly store: Store) {}` is
  rejected by Node's type stripping, which is what runs the checks, because it emits code rather
  than only erasing types. Declare the field and assign it in the constructor body instead. Every
  game core takes a config and a seeded generator in its constructor, so every game core hits this.
  The same rule rules out `enum` and `namespace`, neither of which we want anyway.
- **Import Phaser by name, never as a default.** Phaser 3.90's ESM build exports `Scene`, `Game`,
  `AUTO`, and the rest as named exports and has no default export, even though its type declarations
  say `export = Phaser`. So a scene starts with `import { Scene } from "phaser"` and extends `Scene`,
  and `import Phaser from "phaser"` fails the build rather than the typecheck.

**Never add a dependency for what twenty lines do.** Shuffle, seeded random, and clamp are twenty
lines each and live in `utils/`. This applies with particular force to animation libraries: Phaser
already has tweens and a timeline.

**Constants live in `config.ts`.** No magic numbers in scenes or cores. Every duration, capacity,
threshold, spawn rate, and colour for a game sits in one exported object so it can be tuned during
booth day without reading any logic.

**Delete before you add.** If a helper has one caller, inline it. If a config value never changes,
make it a literal. The shortest working diff wins the review.

**Named exports only,** except where Next requires a default export (pages, layouts, and route
handlers' named HTTP methods are the framework's call, not ours).

## 6. Rules for contributors

This section is the short version for anyone joining the repo, Kashvi included.

1. **Stay inside your own folder.** A new game means one new folder under `lib/games/`, one new
   `app/<slug>/page.tsx`, and one new line in `lib/games/registry.ts`. Those are the only files you
   touch. If you believe you need to change something shared, ask first, because someone else is
   probably mid-change in it.
2. **Do not write styles.** No Tailwind classes, no `className`, no CSS. The pages are plain HTML.
3. **Split logic from rendering.** Section 4.2 is not negotiable and is the first thing reviewed.
4. **Post your score through the shared contract.** Your core returns a `GameResult`, `GameCanvas`
   does the rest. Do not call `fetch` from a scene.
5. **Primitives only.** `this.add.rectangle`, `this.add.circle`, `this.add.text`. No image loading.
6. **Write the check.** A game with no `tests/games/<your-game>/logic.test.ts` is not done.
7. **One branch per game, small commits, and rebase onto `main` before opening a PR.** Because every
   game lives in its own folder, conflicts should be limited to `registry.ts`, which is a one line
   addition each.

## 7. Game specifications

Each specification below defines the state, the inputs, the failure condition, and the score. It
deliberately does not describe what anything looks like beyond what is needed to know the game is
playable, because the look is a later pass.

Each game also has a full OpenSpec change under `openspec/changes/add-<game>-game/`, holding a
proposal, a design document, testable requirements, and an ordered task list. Those artifacts are
the working detail and this section is the summary. If the two disagree, one of them is wrong and
the fix belongs in the same change rather than in a follow up.

### 7.1 Cache Money (`/cache-money`)

A program is running and asking for one block of data at a time. The stream of what it will ask for
next is on screen, so the player can read ahead. They hold three **cache lines**, and a request is
served only if a line already holds that block and it is still fresh. Anything else is a **miss**.

Blocks roll past on the **disk** below. Dragging one into a line loads it, evicting whatever was
there, and that is the only way the cache ever changes. There is no reordering and no emptying a line
without refilling it. A loaded block leaves a gap on the disk, and the gap rolls away with the rest.

The pressure is that the disk does not wait. A block that has rolled out of reach is gone, and the
program keeps asking while the player makes up their mind.

- Failure: the miss counter reaches its limit, meaning the program stalls, or the round timer expires
  with the workload unserved.
- Score: requests served from cache, with the hit rate reported alongside.
- Core surface: `update(deltaMs)`, `loadIntoCache(lineIndex, diskIndex)`, `state`, `result()`, with
  `CacheMoneySession` adding the rules screen and the countdown in front of the round.
- **A miss is drawn as the request carrying on down to the disk**, because that is exactly what a
  miss costs: the block was not held, so it has to be fetched. The core reports whether each request
  was served, since that is a fact about the round rather than a drawing decision, and a scene
  working it out again from a cache that had since changed would eventually get it wrong. A request
  that simply vanished threw the lesson away and looked like it had drifted into the wrong line.

**Nothing in this game is a metaphor for a cache; it is a cache.** The shape of the loop is borrowed
from Sand Clear by Runtogame, but the theme was thrown away: sand became requests, jars became cache
lines holding a tagged block, and the picture became the program's access stream. A tag is what a
real cache matches on, and it is drawn as a colour only because that is how a player tells one from
another at a glance.

**Two orderings inside `update` are rules rather than accidents.** The disk rolls before arriving
requests are served, so a block loaded on the same frame a request arrives still serves it; acting at
the last moment is exactly what the game is asking for. Requests are served before new ones are
issued, so a request born this frame is not aged by the whole of this frame and does not arrive the
instant it appears. Both have checks.

**No phase asks for more tags than there are cache lines.** This was found by measurement rather than
reasoning. The first tuning gave the opening phase four tags against three lines, which is not a
difficulty curve: it is a guaranteed miss on a fixed share of requests however well the player reads
ahead. An attentive strategy served none of eight workloads. Cutting every phase to three tags, and
raising how long a block stays fresh, took that to six of eight.

**A block is named by its position on the disk, not by where it appears on screen.** That is what
lets a player pick one up and carry it while the disk rolls underneath without being handed a
different block. A block only leaves the disk when it is actually dropped into a line, so letting go
anywhere else simply returns it to wherever the disk has carried it to.

**Making every visible block reachable turned the disk from a constraint into a choice**, and the
fairness check caught it immediately: an attentive player served eight workloads out of eight, which
is no game at all. The difficulty moved onto `missLimit`, which came down from twenty to thirteen to
put it back at about five in eight.

**Fairness here is a rate, not a guarantee, and the check says so.** A round nobody can survive is
unfair, and one nobody can lose is not a game, so the check plays a stated attentive strategy across
eight workloads and asserts that most are served and at least one is not. A second check asserts that
a player who never touches the disk loses.

- Checks worth having: a fresh block serves a request and loses a serve; a stale one does not; a
  request with no matching block counts a miss; a request resolves exactly once; loading replaces only
  the named line; the disk rolls untouched and never stalls for a carry; a loaded block leaves a gap
  and cannot be taken twice; the miss limit and the deadline both end the round; a drained stream with
  a request still in flight is not yet a win.

### 7.2 Merge Conflict! (`/merge-conflict`)

A shuffled deck of conflict cards. Each card carries an intent line stating what the code is supposed
to do, a left version, and a right version. The player picks a side. Some cards are "both sides are
wrong", where the correct answer is the third option, rewrite.

- Round: sixty seconds, cards keep coming, no per-card timer at first.
- Failure: the timer expires. There is no death, which makes this the friendliest station.
- Score: correct resolutions, with a streak multiplier and accuracy reported.
- Difficulty: the deck is ordered in bands, from cosmetic differences to logic differences to the
  rewrite cards, so the first few are free.
- Core surface: `update(deltaMs)`, `choose('left' | 'right' | 'rewrite')`, `state`, `result()`.
- Checks: correct choice increases score and streak; wrong choice breaks the streak; the deck never
  repeats a card within a round; the round ends exactly at the configured duration.
- The card deck is data, in `config.ts`, and adding cards must require touching no logic.

### 7.3 Big-O Race (`/big-o-race`)

Five races per round. Each race puts a set of racers on a track, where a racer is a complexity class
with a cost function. Given an input size `n`, a racer's finish time is `f(n)`. Before the race the
player predicts the winner. Then the race is simulated and played back.

There are no constant factors, and this is the point rather than a simplification. Big-O discards
constants, so a race whose winner turned on one would teach the opposite of the notation printed on
its own racers: within Big-O the faster growing class does not win at any `n`. The input size is
therefore a dial on the margin of victory and never on the outcome, which is the lesson worth
leaving with, since a close race and a rout can have the same winner.

The pairings are stricter than "grows more slowly": the two cost functions must not cross anywhere
from `n = 2` upward. Log `n` and root `n` are ordered asymptotically but swap below sixteen items, so
that pairing is deliberately not raced. What the twists trade on instead is which classes players
misrank, which is root `n` against `n` and root `n` against `n log n`, both run at a small `n` so the
finish stays close enough to watch.

- Round: five races, each with a seven second prediction window and a four second playback.
- Failure: none. The round always completes, and a closed window with nothing predicted simply scores
  nothing and moves on, because a booth needs one station nobody can bounce off.
- Score: a hundred a correct prediction, with a further hundred and fifty for a correct twist.
- Core surface: `update(deltaMs)`, `predict(racerId)`, `state`, `result()`, with `BigORaceSession`
  sequencing the rules screen, the countdown and the round exactly as the other two games do.
- The simulation is pure and separate: `simulateRace(racers, n, playbackMs, sampleIntervalMs)` returns
  the final ordering, each racer's finish time, and a progress timeline sampled at a fixed step, and
  the scene does nothing but play the timeline back. Progress is linear in time and normalised so the
  slowest racer finishes exactly at the end of the playback, which keeps a race at `n = 1000000`
  watchable without the simulation knowing anything about the screen. Keeping it a returned timeline
  rather than a live simulation is what will let the cute character animations be added later as a
  purely visual change.
- The winner is withheld from `state` until the prediction window closes. It is the one thing that
  could quietly ruin the game while nothing on screen looked wrong, so it is asserted directly.
- Checks: a known racer set at a known `n` produces the expected ordering; every race is won by its
  slowest growing racer, measured at `GROWTH_PROBE_N = 1000000` rather than at the race's own `n`,
  since growth rate is a claim about large inputs; no race changes its winner when swept from `n = 2`
  to `n = 1000000`; progress values are monotonic and end at 1.

### 7.4 Sort Rush (`/sort-rush`)

A visit is three rounds, each against a better sorting algorithm than the last. Two decisions carry
the whole game.

**The shelf is face down.** A person reads eight numbers at a glance, so a visible shelf makes the
player trivially better than any sorting algorithm and there is no race. Turning the crates over
takes that away: the player learns what is on the shelf the only way a comparison sort can, by
comparing two positions and paying for the answer.

**The opponent moves when the player moves.** Every operation the player spends lets the opponent
take one step of its own algorithm, so a round is decided by which procedure needs fewer operations
and by nothing else. There is no clock on the player at all. Two earlier attempts are worth
recording because both were wrong: a per operation cooldown made the game about waiting, and gating
on wall clock time would have let a fast clicker beat a better method.

- Player input: `compare(i, j)` reports only which of the two positions holds the larger crate, and
  `swap(i, j)` exchanges them. Both cost one operation, and both hand the opponent a step.
- Failure: the operations run out, which is the opponent finishing, or the round cap expires. The
  player is never told they have finished sorting, because they cannot see the shelf; it just ends.
- Score: the opponent's remaining steps when the player finished, summed across rounds.
- Core surface: `update(deltaMs)`, `compare(i, j)`, `swap(i, j)`, `state`, `result()`, with
  `SortRushSession` sequencing rules, countdown, three rounds, and the result after each.
- An answer names positions rather than crates, so an exchange that moves the pair it was about
  reverses it, and one touching only half of it destroys it.

**The shape of a visit.** Rules, a five second countdown, a round, the result, and on to the next,
finishing after the third. Reading is untimed: the rules and every result stay up until the player
presses on, and no clock runs while they are reading. The countdown belongs to the session rather
than the scene, because a countdown drawn while the round was already live would quietly cost the
player their first operations.

The playing screen is deliberately almost bare, holding the shelf, two buttons, and the bar that
empties as operations are spent. Round numbers, clocks and instructions all live on the screens
either side of it. A comparison lands as an event, swelling the two crates and shouting `A > D` for
about a second before settling into the colours that carry the answer.

**The result screen replays the opponent.** Its whole run is played back a step at a time on a loop,
its shelf face up above the player's revealed one. Being told that quicksort took twenty three
operations means very little; watching those twenty three go by, and seeing bubble sort spend most of
its own re-checking pairs it had already settled, is the only part of this game that explains why one
algorithm beats another. The pace is per step rather than a fixed total, so a wasteful algorithm
takes visibly longer to sit through.

**The opponents, and why quicksort is the boss rather than merge sort.** Measured against a player
working systematically, the three rounds give the player about 23, 26 and 24 operations to spend
against a need for about 18, 25 and 33, so the first is won comfortably, the second is a coin toss
and the third is lost by a distance. Merge sort is deliberately not the final opponent: at a size a
person can hold in their head it copies every element on every level and ends up costing more than a
careful human, while quicksort partitions in place and barely moves anything. Real sorting libraries
make the same call, which is why most drop to insertion sort for small arrays.

**Why the player is never shown a value.** Reading values is strictly more powerful than comparing:
learn the shelf in about n operations, sort it in about n more, and roughly 2n beats every
comparison sort at these sizes. That is exactly why counting sort and radix sort exist, and it is
why a comparison flashes the relation, `A > D`, rather than the numbers.

- Checks: every trace replays to a sorted array; a comparison reports only a relation; asking and
  moving cost the same; thinking is free and time alone never moves the opponent; a systematic
  player beats bubble sort and loses to quicksort; each round's opponent needs fewer operations than
  the last on the same shelf.

### 7.5 Kernel Panic, dropped

A fifth game, a WarioWare style runner playing eight second microgames cut down from the other four,
was planned and is not being built. Four games plus Kashvi's Pattern Slice is enough for a booth, and
the runner was the only one of the five whose work was mostly adapters over games that already exist.
Nothing depended on it, so dropping it removed a milestone and no code.

The cores stay separable from their scenes regardless, for the reason given in section 4.2, which is
that every rule in the project is checkable without a browser.

## 8. The scores API

One route, `app/api/scores/route.ts`, with two handlers.

```
GET  /api/scores                          ->  { entries: ScoreEntry[] }   the one booth board
GET  /api/scores?gameId=<id>&limit=<n>   ->  { entries: ScoreEntry[] }   one game's board
POST /api/scores                          ->  { entry: ScoreEntry, rank: number }
     body: { gameId: string, name: string, score: number, stats?: Record<string, number> }
```

The handler itself stays about ten lines per method. It parses, delegates, and responds. Everything
else lives behind it:

- `lib/http/respond.ts` holds `json(data, status)`, `badRequest(message)`, and a small helper that
  safely parses a JSON body and returns a typed result rather than throwing.
- `lib/scores/service.ts` holds `ScoreService`, which validates a submission (known game id, name
  within length limits, score is a finite non negative number), writes it through the store, and
  computes the rank. Validation lives here rather than in the route because any future second caller,
  a batch import or a second route, needs the same rules. It takes both of its collaborators, the
  set of playable game identifiers, rather than importing the registry: rejecting an unknown game is
  a rule about a list, so the list is passed in, and `lib/scores/instance.ts` is the only place that
  knows the list comes from `GAMES`. That is what lets its checks name their own identifiers and
  stay unaffected by which games exist.
- `lib/scores/store.ts` holds the `ScoreStore` interface (`add(entry)`, `top(gameId, limit)`) and
  `MemoryScoreStore`, which is a `Map<string, ScoreEntry[]>` kept sorted on insert.
- `lib/scores/mongoStore.ts` holds `MongoScoreStore`, the same interface against Atlas.

Validation is at the trust boundary and is not something we skip for brevity. An unknown `gameId`, a
missing name, a `NaN` score, and a name over the length limit all return 400 with a message.

### 8.1 Storage

MongoDB Atlas is the only data store in this project. There is one database, `wit-minigames`, and one
collection, `scores`, holding documents shaped exactly like `ScoreEntry`. If a later feature needs
persistence, it becomes another collection in the same database rather than another service.

Static game data (the Merge Conflict card deck, racer definitions, crate counts) is not a data store.
It stays in each game's `config.ts` as a TypeScript literal, because it ships with the code, changes
only when the code changes, and belongs in code review rather than in a database.

Four decisions worth writing down:

1. **The port is asynchronous.** `ScoreStore.add` returns `Promise<void>` and `ScoreStore.top`
   returns `Promise<ScoreEntry[]>`, so `ScoreService.submit` and `ScoreService.top` are async too.
   This is why the Mongo work happens early in the build order rather than late: the change is
   trivial with one game and tedious with six.
2. **`MemoryScoreStore` stays, permanently.** It is what `yarn test` runs against, so the checks need
   no cluster, no network, and no credentials. `lib/scores/instance.ts` is the composition root and
   constructs `MongoScoreStore` when `MONGODB_URI` is set and `MemoryScoreStore` when it is not, so
   a fresh clone runs with no setup and Vercel runs against Atlas.
3. **One client, cached on `globalThis`.** Vercel reuses a warm serverless instance across requests
   but re-evaluates modules on cold start, and a new `MongoClient` per request exhausts the M0
   connection limit quickly. `lib/db/mongo.ts` holds a single cached connect promise and is the only
   file that constructs a client.
4. **One compound index, `{ gameId: 1, score: -1 }`.** Every read we perform is "top N for this
   game", and M0 caps in-memory sorts at 32 MB, so an unindexed sort is a failure waiting for booth
   day rather than a performance question. It is created inside the cached connect promise in
   `lib/db/mongo.ts`, which means once per cold start rather than once per request, and it means a
   new cluster needs no setup step that anyone has to remember. Creating an index that already
   exists is a no-op.
5. **The client is constructed with `ignoreUndefined: true`.** Without it the driver writes an
   absent optional field as `null` and reads it back as `null`, so a `stats?:` field that was never
   set comes back as something the type says it cannot be. This was found by posting a score with no
   stats and reading it back, not by reasoning, and it would have quietly poisoned every optional
   field we ever add.

### 8.2 Live leaderboard updates

**The board on `/` refetches `GET /api/scores` every five seconds and replaces what it shows.** That
is what is built, it costs nothing, and it makes the board current to within one interval.

`components/Leaderboard.tsx` holds one `refresh`, a timer that calls it, and a button that calls the
same thing. A failed refresh is swallowed so the last good board stays on screen, because a booth
laptop dropping one request on venue wifi should not turn a leaderboard into an error message.

The button is temporary. It exists because the push path below is not built yet, so someone watching
a friend finish a round has a way to see the result without waiting out the interval.

The webhook idea is worth writing down precisely because it looks right and is not. Atlas can fire a
database trigger at an HTTPS endpoint on the free tier, but our own `POST /api/scores` handler is the
only writer, so a trigger would tell our app something it just did. The problem a webhook appears to
solve is really fan-out to other browsers, and it does not solve that either: Vercel serverless
instances do not share memory, so an instance receiving the trigger has no connection to the browser
watching the board.

The genuine push option, and the one to reach for first if the timer ever proves too slow, is a
MongoDB change stream piped straight into a server sent events response: the database pushes to the
function and the function pushes to the page, with no trigger to register and no third party. It is
not built yet, because it rested on two facts nobody had verified on our own infrastructure. One is
now settled and one is not.

**Settled:** `collection.watch()` works on our free M0 cluster. A change stream was opened against
the `scores` collection, a document was inserted, and the insert event was delivered. So the free
tier is not the obstacle it was suspected to be.

**Still open:** how long a deployed Vercel hobby function may hold a `text/event-stream` response.
Published answers contradict each other, ranging from ten seconds to three hundred, and this cannot
be settled from a development server because the limit is imposed by the platform rather than by
Next. Measure it against an actual deployment before building the route. Whatever it turns out to be,
the route must close its own response comfortably below it, so a reconnect is a scheduled event
rather than an error, and `EventSource` reconnects on its own with no client code.

Until that is measured the timer is the whole mechanism, and for a booth screen in a room the size of
a foyer it is indistinguishable from push.

### 8.3 Deployment

Vercel hobby tier. One environment variable, `MONGODB_URI`, set in the Vercel project settings and
mirrored into `.env.local` for development. `.env.local` is gitignored and the connection string
never enters the repository. Atlas network access is set to allow connections from anywhere, because
Vercel's function IP addresses are not fixed and the hobby tier has no static egress, so the
credential in the connection string is the only thing guarding the cluster. Give the database user
read and write access to the `wit-minigames` database and nothing else.

## 9. Build order

**M0, the walking skeleton. Done.** Phaser is installed, `Nav`, the index page, `GameCanvas`, the
shared `createGame`, the registry, and the throwaway skeleton scene all exist, and the full scores
stack round trips: a POST returns the stored entry with its rank, a GET returns the board in
descending order, and an unknown game or a blank name returns a 400. The test script is
`node --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test
"lib/**/*.test.ts"`, both warning flags being noise suppression rather than behaviour, and
`allowImportingTsExtensions` is set. `yarn test`, `yarn lint`, and `yarn build` all pass.

Still outstanding from M0: confirming in a browser that the Phaser instance is destroyed and
recreated cleanly under React strict mode's double mount.

**M0b, MongoDB Atlas.** The code is written. `lib/db/mongo.ts` holds the cached client and creates
the index, the `ScoreStore` port is asynchronous, `MongoScoreStore` is implemented, and
`lib/scores/instance.ts` picks its adapter from the presence of `MONGODB_URI`. The cluster exists, the
adapter has been exercised against it, and scores written through it read back in the right order
with the right ranks. What remains is deploying to Vercel with `MONGODB_URI` set in the project
settings and confirming a score posted from the deployment survives a redeploy. The port going
async landed here rather than later because it touches every caller, and there was exactly one
caller at the time.

**M1, Merge Conflict! Done.** `lib/games/merge-conflict/` holds the config, the pure core, and the
scene, its twenty checks sit in `tests/games/merge-conflict/`, and the registry names it. Treat that
folder as the reference implementation: every other game is a copy of its three file shape. Still
outstanding is playing a full round in a browser, which is also where the strict mode double mount
finally gets confirmed.

**M1b, the leaderboard.** Built straight after the first real game, because a board showing one
throwaway placeholder proves nothing and because it touches `app/page.tsx` and `GameCanvas.tsx`,
which M1 disturbs anyway. The index page reads the board on the server, a client component refreshes
it on a timer, and a player sets a name once per laptop that every score afterwards is posted under.
The server sent events path described in section 8.2 is not built, pending the two facts it depends
on.

**M2, Sort Rush. Done.** `lib/games/sort-rush/` holds the config, four sorting traces, the pure
round, the session that sequences a visit, and the scene, with its checks in
`tests/games/sort-rush/`. This is where the precomputed trace pattern was established: a trace
function returns the complete record of an algorithm's run up front and everything else is an index
into it, which is what Big-O Race reuses for race playback and what makes the replay on the result
screen almost free.

It took several goes, and what was thrown away is worth more than what survived, because every one
of these looked reasonable until it was played:

- **A visible shelf.** A person reads eight numbers at a glance, so the player beat every sorting
  algorithm by looking. Turning the crates face down is what made it a game at all.
- **Drag to rearrange.** Phaser treats any pointer movement while the button is held as a drag, so
  clicks and drags kept being taken for one another. Every interaction is a tap now.
- **A cooldown between operations.** It made the game about waiting, and a swap attempted during it
  was silently refused, which read as the game being broken.
- **Gating the opponent on wall clock time.** It would have let a fast clicker with a bad method beat
  quicksort, turning the boss round into a test of clicking speed.
- **Merge sort as the final opponent.** At a size a person can play it costs more than a careful
  human, so it was beatable. Quicksort took its place.

See section 7.4 for what all of that settled into.

**M3, Cache Money. Done.** `lib/games/cache-money/` holds the config, the pure core and the scene,
with its checks in `tests/games/cache-money/`. The core and its checks were finished before the scene
was started, which is what made the tuning tractable: the difficulty was measured by running the core
across eight deals rather than by playing it. See section 7.1 for what that measurement changed.

**M4, Big-O Race. Done.** `lib/games/big-o-race/` holds the config, the pure race simulation, the
round, the session and the scene, with its checks in `tests/games/big-o-race/`. It reuses the
precomputed timeline pattern from M2: every race is simulated when the round is built, so the round is
decided before anybody watches it and the playback is only ever a replay.

Two things are worth recording. The races are asserted rather than asserted about: a check sweeps
every configured race across input sizes from two to a million and proves the winner never moves, so
a retuned race cannot quietly go back to being decided by `n`, which is what an earlier version of
this game did and what Big-O explicitly does not do. And this is the third game to want a rules screen, a
countdown and then a round, which is where the shared wrapper was deliberately not extracted. The
three differ in what the player does during a round, and a wrapper general enough to forward
`predict`, `loadIntoCache` and `compare` alike would have to hand the scene its round object, at which
point it can no longer guard those calls by phase, which is the only job worth doing. What is actually
common is six lines of countdown, and that is cheaper repeated than abstracted.

**M5, Kernel Panic. Dropped**, for the reason in section 7.5. M4 is the last game milestone.

Kashvi's Pattern Slice starts once M0 lands and runs in parallel, using M1 as its reference.

After M4 the polish pass begins, which is where the frontend, GSAP or Framer Motion if genuinely
needed, sprites, attract screens, the projected `/board` route, and the shared code gate all live.
None of it is planned in detail yet, deliberately.

## 10. Definition of done

A game is done when all of these are true:

1. `logic.ts` contains every rule and imports nothing from Phaser, React, or the DOM.
2. Its check under `tests/` passes with `yarn test` and would fail if a rule regressed.
3. `config.ts` holds every tunable number, and changing a number visibly changes the game.
4. `scene.ts` renders the state, forwards input, and contains no rules.
5. The route exists, the nav links to it, and the registry entry is added.
6. Finishing a round posts a result and the score comes back from `GET /api/scores`.
7. The round is hard capped and cannot run forever.
8. Someone who has never seen the game can play it without being told the rules.
9. `yarn build` and `yarn lint` pass.

## 11. Writing conventions

This applies to code and to any markdown in the repo.

- Every file containing pure logic functions or classes has a docstring style comment on the module
  and on each exported function or class, explaining what it does and why it exists, in full
  sentences.
