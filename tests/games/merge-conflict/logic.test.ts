/**
 * Checks for every rule Merge Conflict enforces.
 *
 * They run the core directly with no browser, no Phaser, and no waiting, because time is a number
 * this core is handed rather than something it reads. Each check corresponds to a requirement in
 * the change's spec, so a failure names the rule that broke rather than the symptom.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../../../utils/rng.ts";
import { MERGE_CONFLICT_CONFIG, type MergeConflictConfig } from "../../../lib/games/merge-conflict/config.ts";
import { MergeConflictCore } from "../../../lib/games/merge-conflict/logic.ts";
import { PERFECT } from "../../../lib/games/score.ts";

function newCore(seed = 1, overrides: Partial<MergeConflictConfig> = {}) {
  return new MergeConflictCore({ ...MERGE_CONFLICT_CONFIG, ...overrides }, createRng(seed));
}

/**
 * Answers the current card correctly, which is the move most checks need before their real subject.
 */
function answerCorrectly(core: MergeConflictCore): void {
  core.choose(core.state.card.correct);
}

/**
 * Answers the current card wrongly, picking whichever side the card does not want.
 */
function answerWrongly(core: MergeConflictCore): void {
  core.choose(core.state.card.correct === "left" ? "right" : "left");
}

test("the round does not end on its own", () => {
  const core = newCore();

  assert.equal(core.state.phase, "playing");
  assert.equal(core.state.remainingMs, MERGE_CONFLICT_CONFIG.roundMs);
});

test("the round ends at the configured duration", () => {
  const core = newCore();

  for (let elapsed = 0; elapsed < MERGE_CONFLICT_CONFIG.roundMs; elapsed += 1000) {
    core.update(1000);
  }

  assert.equal(core.state.phase, "finished");
  assert.equal(core.state.remainingMs, 0);
});

test("overshooting the clock clamps rather than going negative", () => {
  const core = newCore();

  core.update(MERGE_CONFLICT_CONFIG.roundMs + 5000);

  assert.equal(core.state.remainingMs, 0);
  assert.equal(core.state.phase, "finished");
});

test("a correct answer scores and starts a streak", () => {
  const core = newCore();

  answerCorrectly(core);

  assert.ok(core.state.score > 0);
  assert.equal(core.state.correct, 1);
  assert.equal(core.state.streak, 1);
});

test("consecutive correct answers raise the streak", () => {
  const core = newCore();

  answerCorrectly(core);
  answerCorrectly(core);
  answerCorrectly(core);

  assert.equal(core.state.streak, 3);
  assert.equal(core.state.bestStreak, 3);
});

test("the best streak survives a broken streak", () => {
  const core = newCore();

  answerCorrectly(core);
  answerCorrectly(core);
  answerCorrectly(core);
  answerWrongly(core);

  assert.equal(core.state.streak, 0);
  assert.equal(core.state.bestStreak, 3);
});

test("a later correct answer in a streak is worth more than the first", () => {
  const core = newCore();

  answerCorrectly(core);
  const first = core.state.score;

  answerCorrectly(core);
  const second = core.state.score - first;

  assert.ok(second > first, `expected ${second} to beat ${first}`);
});

test("the streak multiplier is capped", () => {
  const core = newCore();
  const { streakBonusPerStep, maxStreakMultiplier } = MERGE_CONFLICT_CONFIG;
  const stepsToCap = Math.ceil((maxStreakMultiplier - 1) / streakBonusPerStep);

  for (let answered = 0; answered <= stepsToCap; answered += 1) {
    answerCorrectly(core);
  }

  const beforeCapped = core.state.score;
  answerCorrectly(core);
  const firstCapped = core.state.score - beforeCapped;

  answerCorrectly(core);
  const secondCapped = core.state.score - beforeCapped - firstCapped;

  assert.equal(secondCapped, firstCapped);
});

test("a wrong answer breaks the streak without ending the round", () => {
  const core = newCore();
  const firstCard = core.state.card.id;

  answerWrongly(core);

  assert.equal(core.state.streak, 0);
  assert.equal(core.state.phase, "playing");
  assert.notEqual(core.state.card.id, firstCard);
});

test("the score never goes negative", () => {
  const core = newCore();

  answerWrongly(core);

  assert.ok(core.state.score >= 0);
});

test("rewrite is correct on a trap card and a side is not", () => {
  const trap = MERGE_CONFLICT_CONFIG.deck.find((card) => card.correct === "rewrite");
  assert.ok(trap, "the deck needs at least one rewrite card");

  const deck = [trap];

  const chose = newCore(1, { deck });
  chose.choose("rewrite");
  assert.equal(chose.state.correct, 1);

  const guessed = newCore(1, { deck });
  guessed.choose("left");
  assert.equal(guessed.state.correct, 0);
  assert.equal(guessed.state.streak, 0);
});

test("the first card comes from the lowest band", () => {
  const lowestBand = Math.min(...MERGE_CONFLICT_CONFIG.deck.map((card) => card.band));

  for (const seed of [1, 2, 3, 4, 5]) {
    assert.equal(newCore(seed).state.card.band, lowestBand);
  }
});

test("no card repeats within a single pass through the deck", () => {
  const core = newCore();
  const seen: string[] = [];

  for (let answered = 0; answered < MERGE_CONFLICT_CONFIG.deck.length; answered += 1) {
    seen.push(core.state.card.id);
    answerCorrectly(core);
  }

  assert.equal(new Set(seen).size, MERGE_CONFLICT_CONFIG.deck.length);
});

test("cards never move backwards through the bands within a pass", () => {
  const core = newCore();
  let previousBand = 0;

  for (let answered = 0; answered < MERGE_CONFLICT_CONFIG.deck.length; answered += 1) {
    const { band } = core.state.card;
    assert.ok(band >= previousBand, `band ${band} came after band ${previousBand}`);
    previousBand = band;
    answerCorrectly(core);
  }
});

test("the same seed produces the same card order", () => {
  const first = newCore(99);
  const second = newCore(99);

  for (let answered = 0; answered < MERGE_CONFLICT_CONFIG.deck.length; answered += 1) {
    assert.equal(first.state.card.id, second.state.card.id);
    answerCorrectly(first);
    answerCorrectly(second);
  }
});

test("exhausting the deck does not end the round", () => {
  const core = newCore();

  for (let answered = 0; answered < MERGE_CONFLICT_CONFIG.deck.length + 3; answered += 1) {
    answerCorrectly(core);
  }

  assert.equal(core.state.phase, "playing");
  assert.ok(core.state.card);
});

test("choosing after the round has finished changes nothing", () => {
  const core = newCore();

  answerCorrectly(core);
  core.update(MERGE_CONFLICT_CONFIG.roundMs);

  const { score, streak, answered } = core.state;
  core.choose("left");
  core.choose("rewrite");

  assert.equal(core.state.score, score);
  assert.equal(core.state.streak, streak);
  assert.equal(core.state.answered, answered);
});

test("feedback is shown for the configured duration and then clears", () => {
  const core = newCore();

  answerCorrectly(core);
  assert.equal(core.state.feedback?.wasCorrect, true);

  core.update(MERGE_CONFLICT_CONFIG.feedbackMs);
  assert.equal(core.state.feedback, null);
});

test("the result reports the score, the accuracy, and the best streak", () => {
  const core = newCore();

  answerCorrectly(core);
  answerCorrectly(core);
  answerCorrectly(core);
  answerWrongly(core);
  core.update(MERGE_CONFLICT_CONFIG.roundMs);

  const { gameId, score, stats } = core.result();

  assert.equal(gameId, "merge-conflict");
  // the points the round's own rules produced are now a statistic, and the score is a mark out of a
  // thousand, so that a run here is comparable with a run at any other machine
  assert.equal(stats?.points, core.state.score);
  assert.ok(score > 0 && score <= PERFECT);
  assert.equal(stats?.correct, 3);
  assert.equal(stats?.answered, 4);
  assert.equal(stats?.accuracy, 75);
  assert.equal(stats?.bestStreak, 3);
});

test("accuracy is zero rather than undefined when nothing was answered", () => {
  const core = newCore();

  core.update(MERGE_CONFLICT_CONFIG.roundMs);
  const { score, stats } = core.result();

  assert.equal(score, 0);
  assert.equal(stats?.accuracy, 0);
});
