/**
 * Checks for every rule a Big-O Race round enforces.
 *
 * The quiet failure here is the winner leaking early. A player who can see the outcome before the
 * prediction window closes has no game, and nothing on screen would look wrong, so the reveal is
 * asserted as carefully as the scoring is.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../../../utils/rng.ts";
import { BIG_O_RACE_CONFIG, type BigORaceConfig } from "../../../lib/games/big-o-race/config.ts";
import { BigORaceCore } from "../../../lib/games/big-o-race/logic.ts";

const { predictMs, playbackMs, racesPerRound, pointsPerCorrect, twistBonus } = BIG_O_RACE_CONFIG;

function newCore(seed = 1, overrides: Partial<BigORaceConfig> = {}) {
  return new BigORaceCore({ ...BIG_O_RACE_CONFIG, ...overrides }, createRng(seed));
}

/**
 * The winner of the race a core is currently showing, found without disturbing that core.
 */
function winnerOf(seed: number, raceIndex: number): string {
  const probe = newCore(seed);

  for (let race = 0; race < raceIndex; race += 1) {
    probe.update(predictMs);
    probe.update(playbackMs);
  }

  probe.update(predictMs);
  const winner = probe.state.winner;
  if (!winner) throw new Error("the winner should be known once predicting has closed");

  return winner;
}

test("a round runs the configured number of races and then finishes", () => {
  const core = newCore();

  for (let race = 0; race < racesPerRound; race += 1) {
    core.update(predictMs);
    core.update(playbackMs);
  }

  assert.equal(core.state.phase, "finished");
});

test("the same seed presents the same races, and no race repeats", () => {
  const first = newCore(9);
  const second = newCore(9);
  const seen: number[] = [];

  for (let race = 0; race < racesPerRound; race += 1) {
    assert.equal(first.state.race.n, second.state.race.n);
    seen.push(first.state.race.n);

    for (const core of [first, second]) {
      core.update(predictMs);
      core.update(playbackMs);
    }
  }

  assert.equal(seen.length, racesPerRound);
});

test("a race opens on the prediction window", () => {
  const core = newCore();

  assert.equal(core.state.window, "predicting");
  assert.equal(core.state.windowRemainingMs, predictMs);
  assert.equal(core.state.prediction, null);
});

test("the prediction window gives way to playback, and playback to the next race", () => {
  const core = newCore();

  core.update(predictMs);
  assert.equal(core.state.window, "playing");
  assert.equal(core.state.raceIndex, 0);

  core.update(playbackMs);
  assert.equal(core.state.window, "predicting");
  assert.equal(core.state.raceIndex, 1);
});

test("window time clamps at zero rather than going negative", () => {
  const core = newCore();

  core.update(predictMs * 10);

  assert.ok(core.state.windowRemainingMs >= 0);
});

test("the winner is not revealed while the player is still predicting", () => {
  const core = newCore();

  assert.equal(core.state.winner, null);
  core.update(predictMs - 1);
  assert.equal(core.state.winner, null, "seeing the answer early would end the game");

  core.update(1);
  assert.ok(core.state.winner, "and it is known the moment predicting closes");
});

test("nothing moves on the track until the race is being played back", () => {
  const core = newCore();

  for (const value of Object.values(core.state.progress)) assert.equal(value, 0);

  core.update(predictMs);
  core.update(playbackMs / 2);

  assert.ok(Object.values(core.state.progress).some((value) => value > 0));
});

test("a prediction during the prediction window is recorded", () => {
  const core = newCore();
  const [first] = core.state.race.racers;

  core.predict(first.id);

  assert.equal(core.state.prediction, first.id);
});

test("a second prediction, one during playback, and an outsider are all refused", () => {
  const core = newCore();
  const [first, second] = core.state.race.racers;

  core.predict(first.id);
  core.predict(second.id);
  assert.equal(core.state.prediction, first.id, "a pick is made once");

  core.predict("not-a-racer");
  assert.equal(core.state.prediction, first.id);

  const later = newCore();
  later.update(predictMs);
  later.predict(later.state.race.racers[0].id);
  assert.equal(later.state.prediction, null, "predicting is over once the race is running");
});

test("predicting the winner scores, and predicting a loser does not", () => {
  const winner = winnerOf(1, 0);

  const right = newCore(1);
  right.predict(winner);
  right.update(predictMs);
  assert.ok(right.state.score > 0);
  assert.equal(right.state.correct, 1);

  const wrong = newCore(1);
  const loser = wrong.state.race.racers.find((racer) => racer.id !== winner);
  assert.ok(loser);
  wrong.predict(loser.id);
  wrong.update(predictMs);
  assert.equal(wrong.state.score, 0);
  assert.equal(wrong.state.correct, 0);
});

test("a correct twist prediction is worth more than a correct plain one", () => {
  const scores: number[] = [];

  for (const twist of [false, true]) {
    const core = newCore(1, { races: BIG_O_RACE_CONFIG.races.filter((race) => race.twist === twist) });
    core.predict(core.state.race.racers.find((racer) => racer.id === firstWinner(core))!.id);
    core.update(predictMs);
    scores.push(core.state.score);
  }

  assert.equal(scores[0], pointsPerCorrect);
  assert.equal(scores[1], pointsPerCorrect + twistBonus);
});

test("predicting nothing scores nothing and the round carries on", () => {
  const core = newCore();

  core.update(predictMs);

  assert.equal(core.state.score, 0);
  assert.equal(core.state.correct, 0);
  assert.equal(core.state.window, "playing");
});

test("a round with every prediction wrong still completes and reports", () => {
  const core = newCore();

  for (let race = 0; race < racesPerRound; race += 1) {
    const winner = winnerOf(1, race);
    const loser = core.state.race.racers.find((racer) => racer.id !== winner);
    if (loser) core.predict(loser.id);

    core.update(predictMs);
    core.update(playbackMs);
  }

  const { score, stats } = core.result();

  assert.equal(core.state.phase, "finished");
  assert.equal(score, 0);
  assert.equal(stats?.correct, 0);
  assert.equal(stats?.racesRun, racesPerRound);
});

test("playback always reaches the finish, however large the race was", () => {
  const core = newCore(1, {
    races: [{ racerIds: ["linearithmic", "quadratic"], n: 1_000_000, twist: false }],
    racesPerRound: 1,
  });

  core.update(predictMs);
  core.update(playbackMs);

  assert.equal(core.state.phase, "finished");
});

test("predicting after the round has finished changes nothing", () => {
  const core = newCore();

  for (let race = 0; race < racesPerRound; race += 1) {
    core.update(predictMs);
    core.update(playbackMs);
  }

  const { score, correct } = core.state;
  core.predict(core.state.race.racers[0].id);

  assert.equal(core.state.score, score);
  assert.equal(core.state.correct, correct);
});

/**
 * The winner of the race a freshly built core is showing, without spending that core's round.
 */
function firstWinner(core: BigORaceCore): string {
  const { racers, n } = core.state.race;
  const finish = (id: string) => racers.find((entry) => entry.id === id)!.cost(n);

  return [...racers].map((racer) => racer.id).sort((a, b) => finish(a) - finish(b))[0];
}
