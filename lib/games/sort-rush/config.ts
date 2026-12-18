/**
 * Every tunable number for Sort Rush, including which algorithm each round races.
 *
 * The shelf is face down, so the player learns what is on it the same way a sorting algorithm does,
 * by comparing two positions and paying for the answer. Asking and moving cost the same as each
 * other, and every operation lets the opponent take one step, which turns the round into a race
 * between two procedures rather than a race between eyesight, arithmetic or clicking speed.
 */

import { MEANING, SURFACE } from "../palette.ts";

export type SortAlgorithm = "bubble" | "insertion" | "merge" | "quick";

export type SortRushColours = {
  crate: number;
  slot: number;
  /** A control the player can press right now, which is the only thing on screen in this colour. */
  action: number;
  target: number;
  bigger: number;
  smaller: number;
  cpu: number;
};

/**
 * One round's worth of settings, which is everything a single race needs.
 *
 * There is one speed, not two. Both sides pay exactly the same for an operation, so the round is
 * decided by which procedure needs fewer of them and by nothing else. Lengthening it slows the
 * opponent and the player equally, which buys thinking time without changing who should win. Handing the opponent a speed
 * advantage was tried and thrown away: it makes the last round lost on a handicap rather than on
 * merit, which teaches the wrong thing.
 */
/**
 * `flashMs` is how long the answer to a comparison is shouted before it settles into the crate
 * colours. It exists because an answer that only ever changed two fills read as nothing happening.
 *
 * The replay numbers pace the run through of the opponent's whole algorithm on the result screen.
 * Being told an algorithm took twenty three operations means very little; watching those twenty
 * three go past is what makes the difference between the opponents visible.
 *
 * The pace is per step rather than a fixed total, on purpose. A wasteful algorithm should take
 * visibly longer to watch than an efficient one, because that is the thing being taught.
 */
export type SortRushConfig = {
  roundMs: number;
  crateCount: number;
  minCrateValue: number;
  maxCrateValue: number;
  flashMs: number;
  replayMsPerStep: number;
  replayHoldMs: number;
  algorithm: SortAlgorithm;
  colours: SortRushColours;
};

const COLOURS: SortRushColours = {
  crate: SURFACE.inertLit,
  slot: SURFACE.inert,
  action: MEANING.interface,
  target: MEANING.interface,
  // the answer lights the bigger crate and dims the smaller one, so it reads without the colours
  bigger: MEANING.focus,
  smaller: SURFACE.spent,
  cpu: MEANING.rival,
};

const SHARED = {
  roundMs: 120_000,
  flashMs: 1100,
  replayMsPerStep: 380,
  replayHoldMs: 1600,
  minCrateValue: 1,
  maxCrateValue: 99,
  colours: COLOURS,
};

/**
 * The rounds in order, each against a better algorithm than the last.
 *
 * Measured against a player working systematically, which costs about 18, 25 and 33 operations at
 * these three sizes, the opponents cost about 23, 26 and 24. So the first round is won comfortably,
 * the second is a coin toss, and the third is lost by a distance.
 *
 * Bubble sort loses because it keeps re-checking parts of the shelf that are already in order.
 * Insertion sort stops early and is a genuine contest. Quicksort is the boss rather than merge sort,
 * which is not an obvious choice and is worth writing down: at a size a person can hold in their
 * head, merge sort copies every element on every level and ends up costing more than a careful
 * human, while quicksort partitions in place and barely moves anything. Real sorting libraries know
 * this too, which is why most of them drop to insertion sort for small arrays.
 */
export const SORT_RUSH_ROUNDS: readonly SortRushConfig[] = [
  {
    ...SHARED,
    crateCount: 6,
    algorithm: "bubble",
  },
  {
    ...SHARED,
    crateCount: 7,
    algorithm: "insertion",
  },
  {
    ...SHARED,
    crateCount: 8,
    algorithm: "quick",
  },
];

/**
 * How long the countdown before a round runs for, so a player is never dropped straight into one.
 */
export const COUNTDOWN_MS = 5000;

export const SORT_RUSH_CONFIG: SortRushConfig = SORT_RUSH_ROUNDS[0];
