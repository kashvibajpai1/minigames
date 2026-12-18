/**
 * Every racer, every race, and every tunable number for Big-O Race.
 *
 * A racer is a complexity class with a cost function, and its finish time is that function evaluated
 * at the input size. Keeping the cost function in the configuration rather than switching on a name
 * in the simulation means adding a racer is appending an object.
 *
 * There are deliberately no constant factors. Big-O discards them, so a race decided by one would be
 * teaching the opposite of the notation on the labels: within Big-O the faster growing class never
 * wins, at any input size. The input size therefore sets the margin of victory and nothing else, and
 * that is exactly the lesson, since a race at a small input is close and a race at a large one is a
 * rout while the winner stays the same.
 */

import { MEANING, SURFACE } from "../palette.ts";

export type Racer = {
  readonly id: string;
  readonly label: string;
  /** Work done for an input of size n, which is the whole of what is raced. */
  readonly cost: (n: number) => number;
};

export type Race = {
  readonly racerIds: readonly string[];
  readonly n: number;
  /** Whether this pairing is one players usually get wrong, which is worth more to call correctly. */
  readonly twist: boolean;
};

export type BigORaceColours = {
  readonly track: number;
  readonly racer: number;
  readonly picked: number;
  readonly winner: number;
};

export type BigORaceConfig = {
  readonly predictMs: number;
  readonly playbackMs: number;
  readonly sampleIntervalMs: number;
  readonly racesPerRound: number;
  readonly pointsPerCorrect: number;
  readonly twistBonus: number;
  readonly racers: readonly Racer[];
  readonly races: readonly Race[];
  readonly colours: BigORaceColours;
};

/**
 * The five racers, every one of them safe to evaluate at any input size a race might use.
 *
 * Nothing here grows exponentially, because a cost that overflows to infinity would take the
 * playback normalisation with it and there is no lesson in a race nobody can watch.
 */
const RACERS: readonly Racer[] = [
  { id: "log", label: "log n", cost: (n) => Math.log2(Math.max(2, n)) },
  { id: "root", label: "root n", cost: (n) => Math.sqrt(n) },
  { id: "linear", label: "n", cost: (n) => n },
  { id: "linearithmic", label: "n log n", cost: (n) => n * Math.log2(Math.max(2, n)) },
  { id: "quadratic", label: "n squared", cost: (n) => n * n },
];

/**
 * Five races, ordered so the easy readings come first and the confusing pairings come last.
 *
 * The first three separate classes almost everybody already ranks correctly, at an input large enough
 * that the winner laps the loser. The last two are the pairings players actually get wrong, both of
 * them about root n, which is the class freshers rank worst, and both run at a small input so the
 * finish is close enough to be worth watching.
 *
 * Every pairing here is one whose two cost functions never cross for an input of two or more, which
 * is a stricter requirement than growing more slowly. Log n and root n, for instance, are ordered
 * asymptotically but swap below sixteen items, and a race like that would put the winner back in the
 * hands of the input size, which is the one thing this game must not teach.
 */
const RACES: readonly Race[] = [
  { racerIds: ["linear", "quadratic"], n: 1000, twist: false },
  { racerIds: ["log", "linear"], n: 1000, twist: false },
  { racerIds: ["linearithmic", "quadratic"], n: 200, twist: false },
  { racerIds: ["root", "linear"], n: 9, twist: true },
  { racerIds: ["root", "linearithmic"], n: 16, twist: true },
];

/**
 * The input size used to decide which racer grows most slowly, for checks rather than for play.
 *
 * Growth rate is a statement about what happens as the input grows, so it is measured by making the
 * input large. It is the checks that use this: they compare the winner of each race at its own input
 * size against the winner here, and the two agreeing is the guarantee that the game is about growth
 * rather than about the number printed on the screen.
 */
export const GROWTH_PROBE_N = 1_000_000;

/**
 * How long the countdown before the round runs for, so nobody is dropped straight into one.
 */
export const COUNTDOWN_MS = 5000;

export const BIG_O_RACE_CONFIG: BigORaceConfig = {
  predictMs: 7000,
  playbackMs: 4000,
  sampleIntervalMs: 40,
  racesPerRound: 5,
  pointsPerCorrect: 100,
  twistBonus: 150,
  racers: RACERS,
  races: RACES,
  colours: {
    track: SURFACE.inert,
    racer: MEANING.interface,
    picked: MEANING.focus,
    winner: MEANING.good,
  },
};
