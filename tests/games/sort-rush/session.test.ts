/**
 * Checks for the three round visit that wraps the individual races.
 *
 * The failures worth catching are about time running when it should not: a round whose clock starts
 * during its own countdown quietly costs the player their first few operations, and a round that
 * never gives way to the next is how a player ends up never meeting the opponent the whole game was
 * built around.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../../../utils/rng.ts";
import { COUNTDOWN_MS, SORT_RUSH_ROUNDS } from "../../../lib/games/sort-rush/config.ts";
import { SortRushSession } from "../../../lib/games/sort-rush/session.ts";
import { PERFECT } from "../../../lib/games/score.ts";

function newSession(seed = 1) {
  return new SortRushSession(SORT_RUSH_ROUNDS, createRng(seed));
}

/**
 * Takes a session from wherever it is into a live round.
 */
function beginRound(session: SortRushSession): void {
  session.proceed();
  session.update(COUNTDOWN_MS);
}

/**
 * Runs to the end of the visit, losing every round by never acting.
 */
function idleThrough(session: SortRushSession): void {
  for (let guard = 0; guard < 3000 && session.state.phase !== "finished"; guard += 1) {
    if (session.state.phase === "rules" || session.state.phase === "roundOver") {
      session.proceed();
    } else {
      session.update(500);
    }
  }
}

test("a visit opens on the rules and waits", () => {
  const session = newSession();

  session.update(60_000);

  assert.equal(session.state.phase, "rules", "the rules stay up until the player is ready");
  assert.equal(session.state.round.remainingMs, SORT_RUSH_ROUNDS[0].roundMs);
});

test("proceeding from the rules starts a countdown rather than the round", () => {
  const session = newSession();

  session.proceed();

  assert.equal(session.state.phase, "countdown");
  assert.equal(session.state.countdownMs, COUNTDOWN_MS);
});

test("the round's clock does not run during the countdown", () => {
  const session = newSession();

  session.proceed();
  session.update(COUNTDOWN_MS - 100);

  assert.equal(session.state.phase, "countdown");
  assert.equal(session.state.round.remainingMs, SORT_RUSH_ROUNDS[0].roundMs);
  assert.equal(session.state.round.cpuStepIndex, 0, "the opponent may not get a head start");
});

test("the countdown gives way to a live round", () => {
  const session = newSession();

  beginRound(session);

  assert.equal(session.state.phase, "playing");
  assert.equal(session.state.countdownMs, 0);
});

test("input is ignored until the round is actually live", () => {
  const session = newSession();

  session.compare(0, 1);
  session.swap(0, 1);
  session.proceed();
  session.compare(0, 1);
  session.swap(0, 1);

  assert.equal(session.state.round.operations, 0);
});

test("a finished round waits for the player rather than moving on by itself", () => {
  const session = newSession();

  beginRound(session);
  session.update(SORT_RUSH_ROUNDS[0].roundMs);

  assert.equal(session.state.phase, "roundOver");

  session.update(60_000);

  assert.equal(session.state.phase, "roundOver", "the result stays up until the player presses on");
  assert.equal(session.state.roundIndex, 0);
});

test("proceeding from a result counts down into the next round, with a new shelf", () => {
  const session = newSession();
  const first = [...session.state.round.crates];

  beginRound(session);
  session.update(SORT_RUSH_ROUNDS[0].roundMs);
  session.proceed();

  assert.equal(session.state.phase, "countdown");
  assert.equal(session.state.roundIndex, 1);
  assert.equal(session.state.algorithm, SORT_RUSH_ROUNDS[1].algorithm);

  session.update(COUNTDOWN_MS);

  assert.equal(session.state.phase, "playing");
  assert.notDeepEqual(session.state.round.crates, first);
});

test("the last round knows it is the last, and proceeding from it finishes the visit", () => {
  const session = newSession();
  idleThrough(session);

  assert.equal(session.state.phase, "finished");
  assert.equal(session.result().stats?.roundsPlayed, SORT_RUSH_ROUNDS.length);
});

test("every round is reached, so the last opponent is always met", () => {
  const session = newSession();
  const seen: string[] = [];

  for (let guard = 0; guard < 3000 && session.state.phase !== "finished"; guard += 1) {
    if (session.state.phase === "playing" && !seen.includes(session.state.algorithm)) {
      seen.push(session.state.algorithm);
    }

    if (session.state.phase === "rules" || session.state.phase === "roundOver") {
      session.proceed();
    } else {
      session.update(500);
    }
  }

  assert.deepEqual(
    seen,
    SORT_RUSH_ROUNDS.map((round) => round.algorithm),
  );
});

test("a finished visit ignores everything", () => {
  const session = newSession();
  idleThrough(session);

  session.update(10_000);
  session.proceed();
  session.compare(0, 1);
  session.swap(0, 1);

  assert.equal(session.state.phase, "finished");
  assert.equal(session.result().score, 0);
  assert.equal(session.result().stats?.roundsWon, 0);
});

test("the visit score is the margin summed across the rounds that were won", () => {
  const session = newSession();
  beginRound(session);
  const count = session.state.round.crateCount;

  for (let target = 0; target < count - 1 && session.state.phase === "playing"; target += 1) {
    let smallest = target;

    for (let index = target + 1; index < count; index += 1) {
      session.compare(smallest, index);
      if (session.state.round.lastComparison?.aIsLarger) smallest = index;
    }

    if (smallest !== target) {
      session.swap(target, smallest);
    }
  }

  assert.equal(session.state.phase, "roundOver");
  assert.equal(session.state.round.phase, "won");
  assert.ok(session.state.totalScore > 0, "a won round has to be worth something");

  idleThrough(session);

  assert.equal(session.result().stats?.roundsWon, 1);
  // the margin itself is now reported as a statistic, and the score is that margin as a mark out of
  // a thousand, so that this visit is comparable with a visit to any other machine
  assert.equal(session.result().stats?.stepsSaved, session.state.totalScore);
  assert.ok(session.result().score > 0);
  assert.ok(session.result().score <= PERFECT);
});
