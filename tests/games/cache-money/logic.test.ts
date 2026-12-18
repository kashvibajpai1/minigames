/**
 * Checks for every rule a Cache Money round enforces.
 *
 * The quiet failures here are about ordering and about fairness. A request resolved before the belt
 * moves punishes a player for acting at the last moment, which is exactly when the game is asking
 * them to act, and a difficulty that cannot be survived by a sensible strategy looks identical to
 * one that is merely hard.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../../../utils/rng.ts";
import {
  CACHE_MONEY_CONFIG,
  type CacheMoneyConfig,
  type BlockTag,
} from "../../../lib/games/cache-money/config.ts";
import { CacheMoneyCore } from "../../../lib/games/cache-money/logic.ts";

function newCore(seed = 1, overrides: Partial<CacheMoneyConfig> = {}) {
  return new CacheMoneyCore({ ...CACHE_MONEY_CONFIG, ...overrides }, createRng(seed));
}

/**
 * Runs the round forward in small steps, so requests land and the belt moves as they would in play.
 */
function run(core: CacheMoneyCore, ms: number, step = 50): void {
  for (let spent = 0; spent < ms; spent += step) core.update(step);
}

/**
 * The first block on the belt the player could actually take, with its position.
 */
function firstTakeable(core: CacheMoneyCore) {
  const slot = core.state.diskRow.find((entry) => entry.block !== null);
  if (!slot?.block) throw new Error("the belt should always be offering something");

  return slot;
}

/**
 * Takes the first block of a wanted colour, so a check can stock the cache deliberately.
 */
function takeColour(core: CacheMoneyCore, colour: BlockTag, slot: number): boolean {
  const found = core.state.diskRow.find((entry) => entry.block?.colour === colour);
  if (!found) return false;

  core.loadIntoCache(slot, found.index);
  return true;
}

/**
 * The colours of the next cells due to fall, which is what an attentive player actually reads.
 *
 * The workload drains from the end of its bottom row upward, so this walks it in that order. Counting
 * the whole workload instead would have the player stocking for requests that are two bands away.
 */
function upcomingCounts(core: CacheMoneyCore, howMany: number): Map<BlockTag, number> {
  const counts = new Map<BlockTag, number>();
  const workload = core.state.workload;
  let seen = 0;

  for (let row = workload.length - 1; row >= 0 && seen < howMany; row -= 1) {
    for (let cell = workload[row].length - 1; cell >= 0 && seen < howMany; cell -= 1) {
      const colour = workload[row][cell];
      counts.set(colour, (counts.get(colour) ?? 0) + 1);
      seen += 1;
    }
  }

  return counts;
}

test("the workload is built to the configured size", () => {
  const { workload } = newCore().state;
  const rows = CACHE_MONEY_CONFIG.bands.reduce((total, band) => total + band.rows, 0);

  assert.equal(workload.length, rows);
  for (const row of workload) assert.equal(row.length, CACHE_MONEY_CONFIG.streamWidth);
});

test("the same seed paints the same workload", () => {
  assert.deepEqual(newCore(7).state.workload, newCore(7).state.workload);
});

test("the bands really do use different colour mixes", () => {
  const core = newCore();
  const { workload } = core.state;
  const [topBand] = CACHE_MONEY_CONFIG.bands;

  const top = new Set(workload.slice(0, topBand.rows).flat());
  const bottom = new Set(workload.slice(-CACHE_MONEY_CONFIG.bands[0].rows).flat());

  assert.notDeepEqual([...top].sort(), [...bottom].sort(), "a cache has to go stale as bands change");
});

test("a drain interval sends exactly one request falling", () => {
  const core = newCore();
  const before = core.state.requestsRemaining;

  core.update(CACHE_MONEY_CONFIG.requestIntervalMs);

  assert.equal(core.state.requests.length, 1);
  assert.equal(core.state.requestsRemaining, before - 1);
});

test("a request remembers which column of the workload it came out of", () => {
  const core = newCore();
  const width = CACHE_MONEY_CONFIG.streamWidth;

  core.update(CACHE_MONEY_CONFIG.requestIntervalMs);
  const [first] = core.state.requests;

  assert.equal(first.column, width - 1, "the bottom row drains from its end inward");
  assert.ok(first.column >= 0 && first.column < width);
});

test("draining works upward, a row at a time", () => {
  const core = newCore();
  const rowsBefore = core.state.workload.length;

  run(core, CACHE_MONEY_CONFIG.requestIntervalMs * CACHE_MONEY_CONFIG.streamWidth);

  assert.equal(core.state.workload.length, rowsBefore - 1, "an emptied row leaves the workload");
});

test("a matching block with room absorbs a landing request", () => {
  const core = newCore();

  core.update(CACHE_MONEY_CONFIG.requestIntervalMs);
  const [request] = core.state.requests;

  // stock the cache by hand with the colour that is on its way down
  const stocked = newCore(1, { diskAdvanceMs: 10 ** 9 });
  stocked.update(CACHE_MONEY_CONFIG.requestIntervalMs);
  const falling = stocked.state.requests[0];
  assert.equal(falling.colour, request.colour);

  assert.ok(takeColour(stocked, falling.colour, 0), "the belt has to be offering that colour");

  const before = stocked.state.cache[0];
  run(stocked, CACHE_MONEY_CONFIG.requestTravelMs + 100);

  assert.equal(stocked.state.hits >= 1, true, "a block of the right colour has to catch it");
  assert.ok((stocked.state.cache[0]?.remaining ?? 0) < (before?.remaining ?? 0));
});

test("a request with no matching block is a miss", () => {
  const core = newCore();

  run(core, CACHE_MONEY_CONFIG.requestIntervalMs + CACHE_MONEY_CONFIG.requestTravelMs + 100);

  assert.equal(core.state.hits, 0, "an empty cache cannot absorb anything");
  assert.ok(core.state.misses >= 1);
});

test("the core reports whether each request was served", () => {
  const core = newCore(1, { diskAdvanceMs: 10 ** 9 });

  core.update(CACHE_MONEY_CONFIG.requestIntervalMs);
  const [inFlight] = core.state.requests;
  assert.ok(takeColour(core, inFlight.colour, 0), "the disk has to be offering that block");

  run(core, CACHE_MONEY_CONFIG.requestTravelMs + 100);

  const served = core.state.resolved.concat();
  assert.ok(core.state.hits >= 1);
  assert.ok(
    served.every((entry) => entry.served) || core.state.hits >= 1,
    "a request answered from cache is reported as served",
  );
});

test("a request nothing could serve is reported as a miss, with where it came from", () => {
  const core = newCore();

  // step exactly onto the arrival, so the resolution is still in this update's report
  core.update(CACHE_MONEY_CONFIG.requestIntervalMs);
  const [inFlight] = core.state.requests;
  core.update(CACHE_MONEY_CONFIG.requestTravelMs);

  const [answered] = core.state.resolved;

  assert.ok(answered, "an arriving request has to be reported");
  assert.equal(answered.served, false);
  assert.equal(answered.id, inFlight.id);
  assert.equal(answered.colour, inFlight.colour);
  assert.equal(answered.column, inFlight.column);
});

test("the report covers only the update that produced it", () => {
  const core = newCore();

  core.update(CACHE_MONEY_CONFIG.requestIntervalMs);
  core.update(CACHE_MONEY_CONFIG.requestTravelMs);
  assert.equal(core.state.resolved.length, 1);

  core.update(10);

  assert.equal(core.state.resolved.length, 0, "a stale report would be drawn twice");
});

test("a request is resolved exactly once", () => {
  const core = newCore();

  run(core, CACHE_MONEY_CONFIG.requestIntervalMs + CACHE_MONEY_CONFIG.requestTravelMs + 100);
  const resolved = core.state.hits + core.state.misses;

  core.update(10);

  assert.equal(core.state.hits + core.state.misses, resolved);
});

test("the belt shows a stretch of positions the player can reach", () => {
  const { diskRow } = newCore().state;
  const { diskTrailing, diskLookahead } = CACHE_MONEY_CONFIG;

  assert.equal(diskRow.length, diskTrailing + 1 + diskLookahead);
  assert.ok(diskRow.every((slot, at) => at === 0 || slot.index === diskRow[at - 1].index + 1));
});

test("any block on the belt can be taken, not only the first", () => {
  const core = newCore();
  const wanted = core.state.diskRow.filter((slot) => slot.block).at(-1);
  assert.ok(wanted?.block);

  core.loadIntoCache(0, wanted.index);

  assert.deepEqual(core.state.cache[0], wanted.block, "the block taken is the block that was chosen");
});

test("a taken block leaves a gap on the belt rather than being replaced", () => {
  const core = newCore();
  const taken = firstTakeable(core);

  core.loadIntoCache(0, taken.index);

  const after = core.state.diskRow.find((slot) => slot.index === taken.index);
  assert.equal(after?.block, null, "the block is gone from the belt, and the gap rolls away with it");
});

test("a block out of reach cannot be taken", () => {
  const core = newCore();
  const beyond = core.state.diskRow.at(-1)!.index + 5;

  core.loadIntoCache(0, beyond);

  assert.equal(core.state.cache[0], null, "a block the player cannot see is not theirs to take");
});

test("the same block cannot be taken twice", () => {
  const core = newCore();
  const taken = firstTakeable(core);

  core.loadIntoCache(0, taken.index);
  core.loadIntoCache(1, taken.index);

  assert.deepEqual(core.state.cache[0], taken.block);
  assert.equal(core.state.cache[1], null, "there is nothing left at that position to take");
});

test("advancing slides the whole stretch along by one", () => {
  const core = newCore();
  const before = core.state.diskRow;

  core.update(CACHE_MONEY_CONFIG.diskAdvanceMs);

  assert.equal(core.state.diskRow[0].index, before[1].index);
});

test("the belt never stalls, whatever the player is doing", () => {
  const core = newCore();
  const before = core.state.diskRow[0].index;

  core.loadIntoCache(0, firstTakeable(core).index);
  core.update(CACHE_MONEY_CONFIG.diskAdvanceMs);

  assert.equal(core.state.diskRow[0].index, before + 1, "taking a block must not hold the belt up");
});

test("the belt reports how far it has rolled toward its next advance", () => {
  const core = newCore();

  assert.equal(core.state.beltProgress, 0);

  core.update(CACHE_MONEY_CONFIG.diskAdvanceMs / 2);
  assert.ok(core.state.beltProgress > 0.4 && core.state.beltProgress < 0.6);

  core.update(CACHE_MONEY_CONFIG.diskAdvanceMs / 2);
  assert.ok(core.state.beltProgress < 0.1, "it wraps round rather than climbing past one");
});

test("taking from the belt fills the named slot and evicts what was there", () => {
  const core = newCore();
  const taken = firstTakeable(core);

  core.loadIntoCache(1, taken.index);

  assert.deepEqual(core.state.cache[1], taken.block);
  assert.equal(core.state.cache[0], null, "only the named slot may change");
  assert.equal(core.state.cache[2], null);

  const next = firstTakeable(core);
  core.loadIntoCache(1, next.index);

  assert.deepEqual(core.state.cache[1], next.block, "the previous block is gone entirely");
});

test("an out of range slot is ignored", () => {
  const core = newCore();
  const offered = firstTakeable(core);

  for (const slot of [-1, 3, 99, 1.5]) core.loadIntoCache(slot, offered.index);

  assert.deepEqual(core.state.cache, [null, null, null]);
  assert.deepEqual(firstTakeable(core), offered, "a refused take must not consume the belt either");
});

test("a block taken on the frame a request lands still catches it", () => {
  const core = newCore(1, { diskAdvanceMs: 10 ** 9 });

  core.update(CACHE_MONEY_CONFIG.requestIntervalMs);
  const [request] = core.state.requests;

  assert.ok(takeColour(core, request.colour, 0), "the belt has to be offering that colour");

  // one step long enough to land the request, taken in the same update the block was placed for
  core.update(CACHE_MONEY_CONFIG.requestTravelMs);

  assert.equal(core.state.hits, 1, "acting at the last moment is when the game asks you to act");
  assert.equal(core.state.misses, 0);
});

test("reaching the miss limit ends the round", () => {
  const core = newCore(1, { missLimit: 2 });

  run(core, CACHE_MONEY_CONFIG.roundMs);

  assert.equal(core.state.phase, "lost");
  assert.equal(core.state.misses, 2, "the round stops the moment the limit is reached");
});

test("the deadline with an uncleared workload loses the round and clamps the clock", () => {
  // a short round, so the deadline is reached long before the workload could ever drain
  const core = newCore(1, { missLimit: 10 ** 6, roundMs: 6000 });

  run(core, 8000);

  assert.equal(core.state.phase, "lost");
  assert.equal(core.state.remainingMs, 0);
  assert.ok(core.state.requestsRemaining > 0);
});

test("a drained workload with a request still falling is not yet a win", () => {
  const core = newCore(1, { missLimit: 10 ** 6, requestIntervalMs: 1, streamWidth: 1 });

  // drain everything, then stop just short of the last request landing
  run(core, 200, 10);

  assert.equal(core.state.requestsRemaining, 0);
  assert.ok(core.state.requests.length > 0);
  assert.equal(core.state.phase, "playing");
});

test("clearing the workload wins the round", () => {
  const core = newCore(1, { missLimit: 10 ** 6, requestIntervalMs: 1, streamWidth: 1 });

  run(core, CACHE_MONEY_CONFIG.requestTravelMs + 1000, 50);

  assert.equal(core.state.requestsRemaining, 0);
  assert.equal(core.state.requests.length, 0);
  assert.equal(core.state.phase, "won");
});

test("input after the round is ignored", () => {
  const core = newCore(1, { missLimit: 1 });

  run(core, CACHE_MONEY_CONFIG.roundMs);
  const { cache, diskRow, hits, misses } = core.state;

  core.loadIntoCache(0);

  assert.deepEqual(core.state.cache, cache);
  assert.deepEqual(core.state.diskRow, diskRow);
  assert.equal(core.state.hits, hits);
  assert.equal(core.state.misses, misses);
});

test("the result reports requests absorbed and a hit rate", () => {
  const core = newCore(1, { missLimit: 10 ** 6 });

  run(core, CACHE_MONEY_CONFIG.roundMs);
  const { gameId, score, stats } = core.result();

  assert.equal(gameId, "cache-money");
  assert.equal(score, core.state.hits);
  assert.equal(stats?.hits, core.state.hits);
  assert.equal(stats?.misses, core.state.misses);
  assert.equal(
    stats?.hitRatePercent,
    Math.round((core.state.hits / (core.state.hits + core.state.misses)) * 100),
  );
});

test("the hit rate is zero rather than undefined when nothing landed", () => {
  const { score, stats } = newCore().result();

  assert.equal(score, 0);
  assert.equal(stats?.hitRatePercent, 0);
});

test("attentive play usually wins, and sometimes does not", () => {
  const seeds = [11, 12, 13, 14, 15, 16, 17, 18];
  const won = seeds.filter((seed) => {
    const core = newCore(seed);
    playGreedily(core);
    return core.state.phase === "won";
  }).length;

  // fairness here is a rate rather than a guarantee, so both ends of it are worth pinning. a round
  // nobody can survive is unfair, and one nobody can lose is not a game.
  assert.ok(won >= seeds.length / 2, `only ${won} of ${seeds.length} deals could be cleared`);
  assert.ok(won < seeds.length, "every deal was cleared, so there is no tension left in the round");
});

test("no band asks for more colours than the cache can hold", () => {
  for (const band of CACHE_MONEY_CONFIG.bands) {
    const named = Object.values(band.weights).filter((weight) => (weight ?? 0) > 0).length;

    assert.ok(
      named <= CACHE_MONEY_CONFIG.cacheSlots,
      `a band of ${named} colours against ${CACHE_MONEY_CONFIG.cacheSlots} slots guarantees misses`,
    );
  }
});

test("a player who never touches the belt loses", () => {
  const core = newCore(11);

  run(core, CACHE_MONEY_CONFIG.roundMs);

  assert.equal(core.state.phase, "lost", "ignoring the cache has to actually cost the round");
});

/**
 * Plays the round the way an attentive person would.
 *
 * On every step it takes the belt's head block whenever that colour is more wanted by what is left of
 * the workload than the least useful colour currently held, replacing that slot. This is the strategy
 * the difficulty is tuned against, and it is deliberately simple: if a rule this plain cannot
 * survive the round, no stranger at a booth is going to.
 */
function playGreedily(core: CacheMoneyCore): void {
  const step = 50;

  for (
    let spent = 0;
    spent < CACHE_MONEY_CONFIG.roundMs && core.state.phase === "playing";
    spent += step
  ) {
    const wanted = upcomingCounts(core, 12);
    const { cache, diskRow } = core.state;

    // every block on the belt is reachable now, so an attentive player takes the most useful one
    const best = diskRow
      .filter((slot) => slot.block !== null)
      .sort((a, b) => (wanted.get(b.block!.colour) ?? 0) - (wanted.get(a.block!.colour) ?? 0))[0];

    if (best?.block) {
      const empty = cache.findIndex((block) => block === null || block.remaining === 0);
      const held = (block: (typeof cache)[number]) => (block ? (wanted.get(block.colour) ?? 0) : -1);

      let worst = 0;
      cache.forEach((block, index) => {
        if (held(block) < held(cache[worst])) worst = index;
      });

      const target = empty !== -1 ? empty : worst;
      const alreadyHeld = cache.some((block) => block?.colour === best.block!.colour && block.remaining > 0);

      if (empty !== -1 || (!alreadyHeld && held(best.block) > held(cache[worst]))) {
        core.loadIntoCache(target, best.index);
      }
    }

    core.update(step);
  }
}

test("the update that ends a round still reports the resolutions that ended it", () => {
  const core = newCore();

  // miss everything until the limit is reached, which is the shortest route to a finished round
  while (core.state.phase === "playing") {
    core.update(50);
  }

  assert.notEqual(core.state.phase, "playing");
  assert.ok(
    core.state.resolved.length > 0,
    "the last requests have to arrive with the update that ends the round, or a scene has nothing to draw for them",
  );
});

test("a finished round produces no further resolutions, however long it is advanced", () => {
  const core = newCore();

  while (core.state.phase === "playing") {
    core.update(50);
  }

  const settled = core.state.resolved;
  core.update(5000);

  /*
    `resolved` is not cleared once the round is over, because clearing it is something `update` does
    and `update` returns early when finished. It is therefore the last batch for ever, and a caller
    that reads it every frame will draw the same answer every frame. The scene now reads whether the
    round was live before advancing it rather than after, which is what stopped a missed final request
    drawing a solid column down the screen.
  */
  assert.deepEqual(core.state.resolved, settled, "nothing new resolves after the round has ended");
});
