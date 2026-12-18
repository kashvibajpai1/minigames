/**
 * Every tunable number and every colour for Cache Money, in one place.
 *
 * A program is running and asking for one block of data at a time. The player holds a few cache
 * lines, and a request is served only if a line already holds that block and it is still fresh.
 * Anything else is a miss, exactly as it would be on a real machine.
 *
 * `diskLookahead` and `diskTrailing` are how much of the disk the player can see, and therefore
 * reach, ahead of and behind the current position. Both are large enough that it runs past the edges
 * of the screen, so it reads as rolling rather than resetting.
 *
 * Because every visible block can be taken, the disk is a choice rather than a constraint, and the
 * difficulty rests on `missLimit` and `servesPerLine` instead. Measured against an attentive player,
 * a limit of twenty served every workload and left no tension at all; thirteen clears about five in
 * eight, which is where it sits.
 *
 * The shape of the loop is borrowed from Sand Clear by Runtogame, but none of its theme is: every
 * piece here is what it claims to be.
 */

import { IDENTITY, MEANING, SURFACE } from "../palette.ts";

export type BlockTag = "amber" | "rose" | "teal" | "violet" | "lime";

export type CacheMoneyColours = {
  readonly blocks: Readonly<Record<BlockTag, number>>;
  readonly slot: number;
  readonly disk: number;
  readonly hit: number;
  readonly miss: number;
};

/**
 * One phase of the program's run, and the mix of blocks it tends to ask for.
 *
 * Phases are what make the game teach something. Real programs do not access memory uniformly: they
 * work on one structure for a while and then move to another, and a cache stocked for the last phase
 * starts missing on the next. Weights are relative, so a phase naming two tags at four and one is
 * drawing four fifths of its requests from the first.
 */
export type WorkloadPhase = {
  readonly rows: number;
  readonly weights: Readonly<Partial<Record<BlockTag, number>>>;
};

export type CacheMoneyConfig = {
  readonly roundMs: number;
  readonly streamWidth: number;
  readonly cacheSlots: number;
  readonly servesPerLine: number;
  readonly requestTravelMs: number;
  readonly requestIntervalMs: number;
  readonly diskAdvanceMs: number;
  readonly diskLookahead: number;
  readonly diskTrailing: number;
  readonly missLimit: number;
  readonly bands: readonly WorkloadPhase[];
  readonly colours: CacheMoneyColours;
};

const COLOURS: CacheMoneyColours = {
  // a block's colour is its identity and means nothing else, so these come from the identity set
  blocks: { ...IDENTITY },
  slot: SURFACE.inert,
  disk: SURFACE.inertLit,
  hit: MEANING.good,
  miss: MEANING.bad,
};

/**
 * The program runs from the bottom of this list upward, so the last entry is its opening phase.
 *
 * It opens on two tags, which is enough to teach the loop with three lines in hand. The next phase
 * drops one of those and brings in two more, so a cache that was perfect a moment ago starts missing.
 * The last phase changes again.
 *
 * No phase names more tags than there are cache lines. A phase of four against three lines is not a
 * difficulty curve, it is a guaranteed miss on a fixed share of the requests no matter how well the
 * player reads ahead, and losing to arithmetic teaches nothing.
 */
const BANDS: readonly WorkloadPhase[] = [
  { rows: 3, weights: { rose: 3, violet: 3, lime: 2 } },
  { rows: 3, weights: { teal: 4, violet: 3, lime: 1 } },
  { rows: 4, weights: { amber: 4, teal: 3 } },
];

export const CACHE_MONEY_CONFIG: CacheMoneyConfig = {
  roundMs: 60_000,
  streamWidth: 6,
  cacheSlots: 3,
  servesPerLine: 6,
  requestTravelMs: 1600,
  requestIntervalMs: 900,
  diskAdvanceMs: 2200,
  diskLookahead: 11,
  diskTrailing: 2,
  missLimit: 13,
  bands: BANDS,
  colours: COLOURS,
};

/**
 * How long the countdown before the round runs for, so nobody is dropped straight into a live one.
 */
export const COUNTDOWN_MS = 5000;

/**
 * Every block tag, in a fixed order so that seeded runs are reproducible.
 *
 * A tag is what a cache actually matches on. These are named after colours because that is how the
 * player tells them apart on screen, and nothing else about them matters.
 */
export const COLOUR_IDS: readonly BlockTag[] = ["amber", "rose", "teal", "violet", "lime"];
