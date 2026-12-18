/**
 * Checks for the visit that wraps a Cache Money round.
 *
 * The failure worth catching is a round whose workload starts draining behind the rules or the
 * countdown. A player would lose requests they never saw and never learn why, which looks exactly like
 * the game being unfair rather than the wrapper being wrong.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../../../utils/rng.ts";
import { CACHE_MONEY_CONFIG, COUNTDOWN_MS } from "../../../lib/games/cache-money/config.ts";
import { CacheMoneySession } from "../../../lib/games/cache-money/session.ts";

function newSession(seed = 1) {
  return new CacheMoneySession(CACHE_MONEY_CONFIG, createRng(seed));
}

test("a visit opens on the rules and waits", () => {
  const session = newSession();

  session.update(30_000);

  assert.equal(session.state.phase, "rules");
  assert.equal(session.state.round.requestsRemaining > 0, true);
  assert.equal(session.state.round.requests.length, 0, "nothing may drain while the rules are up");
});

test("proceeding starts a countdown rather than the round", () => {
  const session = newSession();

  session.proceed();

  assert.equal(session.state.phase, "countdown");
  assert.equal(session.state.countdownMs, COUNTDOWN_MS);
});

test("the workload does not drain during the countdown", () => {
  const session = newSession();
  const before = session.state.round.requestsRemaining;

  session.proceed();
  session.update(COUNTDOWN_MS - 100);

  assert.equal(session.state.phase, "countdown");
  assert.equal(session.state.round.requestsRemaining, before);
  assert.equal(session.state.round.requests.length, 0);
});

test("the countdown gives way to a live round", () => {
  const session = newSession();

  session.proceed();
  session.update(COUNTDOWN_MS);

  assert.equal(session.state.phase, "playing");

  session.update(CACHE_MONEY_CONFIG.requestIntervalMs);

  assert.equal(session.state.round.requests.length, 1, "now the workload is allowed to drain");
});

test("taking from the belt is ignored until the round is live", () => {
  const session = newSession();

  session.loadIntoCache(0);
  session.proceed();
  session.loadIntoCache(0);

  assert.deepEqual(session.state.round.cache, [null, null, null]);
});

test("a finished round finishes the visit and stops accepting input", () => {
  const session = newSession();

  session.proceed();
  session.update(COUNTDOWN_MS);
  for (let spent = 0; spent < CACHE_MONEY_CONFIG.roundMs; spent += 100) session.update(100);

  assert.equal(session.state.phase, "finished");

  const { cache } = session.state.round;
  session.loadIntoCache(0);

  assert.deepEqual(session.state.round.cache, cache);
  assert.equal(session.result().gameId, "cache-money");
});
