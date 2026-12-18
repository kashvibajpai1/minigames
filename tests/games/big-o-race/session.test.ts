/**
 * Checks for the visit that wraps a Big-O Race round.
 *
 * The failure worth catching is a prediction window that starts running behind the rules or the
 * countdown. A player would lose seconds they never had and never learn why, which reads as the
 * game being unfair rather than the wrapper being wrong.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../../../utils/rng.ts";
import { BIG_O_RACE_CONFIG, COUNTDOWN_MS } from "../../../lib/games/big-o-race/config.ts";
import { BigORaceSession } from "../../../lib/games/big-o-race/session.ts";

const { predictMs, playbackMs, racesPerRound } = BIG_O_RACE_CONFIG;

function newSession(seed = 1) {
  return new BigORaceSession(BIG_O_RACE_CONFIG, createRng(seed));
}

test("a visit opens on the rules and waits", () => {
  const session = newSession();

  session.update(60_000);

  assert.equal(session.state.phase, "rules");
  assert.equal(session.state.round.windowRemainingMs, predictMs, "no clock may run behind the rules");
});

test("proceeding starts a countdown rather than the round", () => {
  const session = newSession();

  session.proceed();

  assert.equal(session.state.phase, "countdown");
  assert.equal(session.state.countdownMs, COUNTDOWN_MS);
});

test("the prediction window does not run during the countdown", () => {
  const session = newSession();

  session.proceed();
  session.update(COUNTDOWN_MS - 100);

  assert.equal(session.state.phase, "countdown");
  assert.equal(session.state.round.windowRemainingMs, predictMs);
  assert.equal(session.state.round.raceIndex, 0);
});

test("the countdown gives way to a live round", () => {
  const session = newSession();

  session.proceed();
  session.update(COUNTDOWN_MS);

  assert.equal(session.state.phase, "playing");
  assert.equal(session.state.round.window, "predicting");
});

test("predictions are ignored until the round is live", () => {
  const session = newSession();
  const pick = session.state.round.race.racers[0].id;

  session.predict(pick);
  session.proceed();
  session.predict(pick);

  assert.equal(session.state.round.prediction, null);
});

test("the visit finishes with the round and stops accepting predictions", () => {
  const session = newSession();

  session.proceed();
  session.update(COUNTDOWN_MS);
  for (let race = 0; race < racesPerRound; race += 1) {
    session.update(predictMs);
    session.update(playbackMs);
  }

  assert.equal(session.state.phase, "finished");

  session.predict(session.state.round.race.racers[0].id);

  assert.equal(session.state.round.prediction, null);
  assert.equal(session.result().gameId, "big-o-race");
});
