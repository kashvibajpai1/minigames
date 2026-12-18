/**
 * Checks for every rule a Sort Rush round enforces.
 *
 * The shelf is face down, so the rules worth protecting are about what the player is told and what
 * it cost them. A comparison that leaked a value, or one that were free, would quietly turn the
 * game back into eyesight against arithmetic, and nothing on screen would look wrong.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng } from "../../../utils/rng.ts";
import {
  SORT_RUSH_CONFIG,
  SORT_RUSH_ROUNDS,
  type SortRushConfig,
} from "../../../lib/games/sort-rush/config.ts";
import { SortRushCore } from "../../../lib/games/sort-rush/logic.ts";

function newCore(seed = 1, overrides: Partial<SortRushConfig> = {}) {
  return new SortRushCore({ ...SORT_RUSH_CONFIG, ...overrides }, createRng(seed));
}

/**
 * Plays a round the way a systematic player would, using selection sort.
 *
 * Every fact it acts on is bought with a comparison, exactly as the player must, so the operations
 * it spends are the operations a competent person would spend. It is the yardstick the difficulty
 * is tuned against.
 */
function playSelectionSort(core: SortRushCore): void {
  const count = core.state.crateCount;

  for (let target = 0; target < count - 1 && core.state.phase === "playing"; target += 1) {
    let smallest = target;

    for (let index = target + 1; index < count; index += 1) {
      core.compare(smallest, index);

      if (core.state.lastComparison?.aIsLarger) smallest = index;
    }

    if (smallest !== target) {
      core.swap(target, smallest);
    }
  }
}

test("the starting shelf has the configured size and is not already sorted", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { crates } = newCore(seed).state;

    assert.equal(crates.length, SORT_RUSH_CONFIG.crateCount);
    assert.ok(
      crates.some((value, index) => index > 0 && crates[index - 1] > value),
      `seed ${seed} dealt an already sorted shelf`,
    );
  }
});

test("the same seed deals the same shelf", () => {
  assert.deepEqual(newCore(7).state.crates, newCore(7).state.crates);
});

test("a comparison reports only which position is larger", () => {
  const core = newCore();
  const [first, second] = core.state.crates;

  core.compare(0, 1);

  assert.deepEqual(core.state.lastComparison, { a: 0, b: 1, aIsLarger: first > second });
});

test("a comparison costs an operation and changes nothing on the shelf", () => {
  const core = newCore();
  const before = [...core.state.crates];

  core.compare(0, 1);

  assert.deepEqual(core.state.crates, before);
  assert.equal(core.state.comparisons, 1);
  assert.equal(core.state.operations, 1);
});

test("comparisons and exchanges are charged the same, because that is the whole lesson", () => {
  const compared = newCore();
  const swapped = newCore();

  compared.compare(0, 1);
  swapped.swap(0, 1);

  assert.equal(compared.state.operations, swapped.state.operations);
  assert.equal(compared.state.cpuStepIndex, swapped.state.cpuStepIndex);
});

test("operations happen one after another, with nothing to wait for", () => {
  const core = newCore();

  core.compare(0, 1);
  core.compare(2, 3);
  core.swap(2, 3);

  assert.equal(core.state.operations, 3, "no cooldown may swallow a move the player asked for");
});

test("an illegal operation is refused without disturbing anything", () => {
  const core = newCore();
  const before = [...core.state.crates];

  for (const [i, j] of [
    [0, 99],
    [-1, 2],
    [3, 3],
    [0, 1.5],
  ]) {
    core.swap(i, j);
    core.compare(i, j);
  }

  assert.deepEqual(core.state.crates, before);
  assert.equal(core.state.operations, 0);
  assert.equal(core.state.lastComparison, null);
});

test("sorting the shelf wins immediately, even though the player cannot see that it is", () => {
  const core = newCore();

  playSelectionSort(core);

  assert.equal(core.state.phase, "won");
});

test("a partially sorted shelf does not end the round", () => {
  const core = newCore();

  core.swap(0, 1);

  assert.equal(core.state.phase, "playing");
});

test("the opponent takes exactly one step per operation the player spends", () => {
  const core = newCore();

  assert.equal(core.state.cpuStepIndex, 0);

  core.compare(0, 1);
  assert.equal(core.state.cpuStepIndex, 1);

  core.swap(0, 1);
  assert.equal(core.state.cpuStepIndex, 2);
});

test("time alone never moves the opponent, however long a player thinks", () => {
  const core = newCore();

  core.update(30_000);

  assert.equal(core.state.cpuStepIndex, 0, "thinking has to be free, or the game is about timing");
  assert.equal(core.state.phase, "playing");
});

test("running out of operations loses the round", () => {
  const core = newCore();
  const budget = core.state.cpuTotalSteps;

  for (let spent = 0; spent < budget && core.state.phase === "playing"; spent += 1) {
    core.compare(0, 1);
  }

  assert.equal(core.state.phase, "lost");
  assert.equal(core.state.cpuStepIndex, budget);
});

test("the deadline with an unsorted shelf loses the round and clamps the clock", () => {
  const core = newCore();

  core.update(SORT_RUSH_CONFIG.roundMs + 5000);

  assert.equal(core.state.phase, "lost");
  assert.equal(core.state.remainingMs, 0);
});

test("a win is not overturned afterwards, and the final move is never beaten to the line", () => {
  const core = newCore();

  playSelectionSort(core);
  core.update(SORT_RUSH_CONFIG.roundMs * 10);

  assert.equal(core.state.phase, "won");
});

test("operations after the round has ended change nothing", () => {
  const core = newCore();

  playSelectionSort(core);
  const { crates, operations } = core.state;

  core.swap(0, 1);
  core.compare(0, 1);

  assert.deepEqual(core.state.crates, crates);
  assert.equal(core.state.operations, operations);
});

test("the opponent's shelf starts as the deal, changes, and ends up sorted", () => {
  const core = newCore();
  const deal = [...core.state.crates];

  assert.deepEqual(core.state.cpuCrates, deal);

  for (let spent = 0; spent < Math.floor(core.state.cpuTotalSteps / 2); spent += 1) {
    core.compare(0, 1);
  }
  assert.notDeepEqual(core.state.cpuCrates, deal);

  while (core.state.phase === "playing") core.compare(0, 1);
  assert.deepEqual(core.state.cpuCrates, [...deal].sort((a, b) => a - b));
});

test("winning reports the work the opponent had left, and losing reports zero", () => {
  const won = newCore();
  playSelectionSort(won);
  const winning = won.result();

  assert.equal(winning.gameId, "sort-rush");
  assert.equal(winning.score, won.state.cpuTotalSteps - won.state.cpuStepIndex);
  assert.equal(winning.stats?.won, 1);
  assert.equal(winning.stats?.operations, won.state.operations);

  const lost = newCore();
  while (lost.state.phase === "playing") lost.compare(0, 1);

  assert.equal(lost.result().score, 0);
  assert.equal(lost.result().stats?.won, 0);
});

test("a systematic player beats bubble sort in the first round", () => {
  for (const seed of [11, 12, 13, 14, 15]) {
    const core = new SortRushCore(SORT_RUSH_ROUNDS[0], createRng(seed));

    playSelectionSort(core);

    assert.equal(core.state.phase, "won", `seed ${seed} could not be won by playing properly`);
  }
});

test("a player who compares at random does not beat bubble sort", () => {
  const round = SORT_RUSH_ROUNDS[0];
  const core = new SortRushCore(round, createRng(11));
  const flail = createRng(99);

  while (core.state.phase === "playing") {
    const i = Math.floor(flail() * core.state.crateCount);
    const j = Math.floor(flail() * core.state.crateCount);

    core.update(round.msPerOperation);
    core.compare(i, j);
  }

  assert.equal(core.state.phase, "lost", "poking about has to actually cost the round");
});

test("insertion sort in the second round wastes less work per crate than bubble sort", () => {
  const bubble = new SortRushCore(SORT_RUSH_ROUNDS[0], createRng(21));
  const insertion = new SortRushCore(SORT_RUSH_ROUNDS[1], createRng(21));

  assert.ok(
    insertion.state.cpuTotalSteps / insertion.state.crateCount <
      bubble.state.cpuTotalSteps / bubble.state.crateCount,
    "the second opponent has to be genuinely better than the first",
  );
});

test("the last opponent wins however carefully the player works", () => {
  for (const seed of [11, 12, 13, 14, 15]) {
    const core = new SortRushCore(SORT_RUSH_ROUNDS[2], createRng(seed));

    playSelectionSort(core);

    assert.equal(core.state.phase, "lost", `seed ${seed} let the player beat the last opponent`);
  }
});

test("each round faces an algorithm that needs fewer operations than the one before", () => {
  // compared on one shelf of the same size, so the ranking is about the algorithms and not the size
  const deal = new SortRushCore(
    { ...SORT_RUSH_CONFIG, crateCount: 8 },
    createRng(21),
  ).state.crates;

  const cost = (algorithm: SortRushConfig["algorithm"]) =>
    new SortRushCore({ ...SORT_RUSH_CONFIG, crateCount: 8, algorithm }, createRng(21)).state
      .cpuTotalSteps;

  const order = SORT_RUSH_ROUNDS.map((round) => cost(round.algorithm));

  assert.equal(deal.length, 8);
  for (let index = 1; index < order.length; index += 1) {
    assert.ok(
      order[index] < order[index - 1],
      `round ${index + 1} races ${order[index]} operations, which is no better than round ${index}`,
    );
  }
});

test("merge sort is not the boss, because at this size it costs more than a careful player", () => {
  const cost = (algorithm: SortRushConfig["algorithm"]) =>
    new SortRushCore({ ...SORT_RUSH_CONFIG, crateCount: 8, algorithm }, createRng(21)).state
      .cpuTotalSteps;

  assert.ok(
    cost("quick") < cost("merge"),
    "quicksort partitions in place, merge sort copies everything, and that gap is the whole reason",
  );
});

test("exchanging the pair that was just asked about reverses the answer", () => {
  const core = newCore();

  core.compare(0, 1);
  const asked = core.state.lastComparison;
  assert.ok(asked);

  core.swap(0, 1);

  const after = core.state.lastComparison;
  assert.ok(after, "the answer still describes these two positions, the other way round");
  assert.equal(after.a, asked.a);
  assert.equal(after.b, asked.b);
  assert.notEqual(after.aIsLarger, asked.aIsLarger);
});

test("the reversed answer still matches what is actually on the shelf", () => {
  const core = newCore();

  core.compare(0, 1);
  core.swap(0, 1);

  const answer = core.state.lastComparison;
  assert.ok(answer);
  assert.equal(answer.aIsLarger, core.state.crates[answer.a] > core.state.crates[answer.b]);
});

test("an exchange touching only one compared position throws the answer away", () => {
  const core = newCore();

  core.compare(0, 1);
  core.swap(1, 3);

  assert.equal(core.state.lastComparison, null, "what arrived has never been compared with anything");
});

test("an exchange nowhere near the compared pair leaves the answer alone", () => {
  const core = newCore();

  core.compare(0, 1);
  const asked = core.state.lastComparison;

  core.swap(2, 3);

  assert.deepEqual(core.state.lastComparison, asked);
});

test("the opponent's run can be replayed from the start to a sorted finish", () => {
  const core = newCore();
  const deal = [...core.state.crates];
  const total = core.state.cpuTotalSteps;

  assert.deepEqual(core.opponentAt(0).crates, deal, "a replay starts from the shelf both were dealt");
  assert.deepEqual(
    core.opponentAt(total).crates,
    [...deal].sort((a, b) => a - b),
    "and ends with the opponent's shelf in order",
  );
  assert.equal(core.opponentAt(total).step, null, "there is nothing left for it to do");
});

test("a replay reports the step the opponent was about to take", () => {
  const core = newCore();

  const opening = core.opponentAt(0);

  assert.ok(opening.step, "there is a first step to point at");
  assert.ok(["compare", "swap", "write"].includes(opening.step.kind));
});

test("a replay position outside the run is clamped rather than breaking", () => {
  const core = newCore();
  const total = core.state.cpuTotalSteps;

  assert.deepEqual(core.opponentAt(-5).crates, core.opponentAt(0).crates);
  assert.deepEqual(core.opponentAt(total + 99).crates, core.opponentAt(total).crates);
});

test("a replay does not disturb the round it is replaying", () => {
  const core = newCore();
  const before = [...core.state.crates];

  core.opponentAt(3);
  core.opponentAt(0);

  assert.deepEqual(core.state.crates, before);
  assert.equal(core.state.operations, 0);
});
