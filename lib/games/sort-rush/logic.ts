/**
 * Every rule of one Sort Rush round, with no idea that a screen exists.
 *
 * The shelf is face down. The player learns what is on it the only way a comparison sort can, by
 * comparing two positions and paying an operation for the answer, and exchanges cost the same. The
 * opponent takes one step of its own algorithm for every operation the player spends, so the round
 * is won by whoever needs fewer operations and by nothing else.
 *
 * There is deliberately no clock on the player. Waiting out a cooldown between moves made the game
 * about timing, which is not what it is trying to teach, and gating on wall clock time would let a
 * fast clicker beat a better method. Tying the opponent to the player's own operations removes both
 * problems: think for as long as you like, and every move you make, it makes one too.
 *
 * This file imports nothing from Phaser, reads no clock, touches no DOM, and generates no unseeded
 * randomness, so a whole round can be played out by a plain assert.
 */

import type { Rng } from "../../../utils/rng.ts";
import { shuffle } from "../../../utils/rng.ts";
import type { SortRushConfig } from "./config.ts";
import {
  bubbleSortTrace,
  insertionSortTrace,
  mergeSortTrace,
  quickSortTrace,
  replayTrace,
  type SortStep,
} from "./trace.ts";
import type { GameResult } from "../types.ts";

export type SortRushPhase = "playing" | "won" | "lost";

/**
 * The answer to the last question the player asked of the shelf.
 *
 * Only the relation is reported, never the values, because being told which of two positions holds
 * the larger crate is exactly what a comparison sort learns from a comparison and no more.
 */
export type Comparison = {
  readonly a: number;
  readonly b: number;
  readonly aIsLarger: boolean;
};

export type SortRushState = {
  readonly crateCount: number;
  readonly crates: readonly number[];
  readonly cpuCrates: readonly number[];
  readonly cpuStep: SortStep | null;
  readonly lastComparison: Comparison | null;
  readonly operations: number;
  readonly comparisons: number;
  readonly playerSwaps: number;
  readonly remainingMs: number;
  readonly cpuStepIndex: number;
  readonly cpuTotalSteps: number;
  readonly phase: SortRushPhase;
};

const TRACERS = {
  bubble: bubbleSortTrace,
  insertion: insertionSortTrace,
  merge: mergeSortTrace,
  quick: quickSortTrace,
};

/**
 * Runs one round of Sort Rush, which ends when the shelf is sorted, the opponent finishes, or time
 * runs out, whichever happens first.
 */
export class SortRushCore {
  private readonly config: SortRushConfig;
  private readonly trace: readonly SortStep[];
  private readonly deal: readonly number[];

  private crates: number[];
  private elapsedMs = 0;
  private comparisons = 0;
  private playerSwaps = 0;
  private lastComparison: Comparison | null = null;
  private phase: SortRushPhase = "playing";

  constructor(config: SortRushConfig, rng: Rng) {
    if (config.crateCount < 2) {
      throw new Error("Sort Rush needs at least two crates to be a game.");
    }

    this.config = config;
    this.crates = this.dealCrates(rng);
    this.deal = [...this.crates];
    this.trace = TRACERS[config.algorithm](this.deal);
  }

  get state(): SortRushState {
    return {
      crateCount: this.crates.length,
      crates: this.crates,
      cpuCrates: this.cpuCrates,
      cpuStep: this.trace[this.cpuStepIndex] ?? null,
      lastComparison: this.lastComparison,
      operations: this.comparisons + this.playerSwaps,
      comparisons: this.comparisons,
      playerSwaps: this.playerSwaps,
      remainingMs: Math.max(0, this.config.roundMs - this.elapsedMs),
      cpuStepIndex: this.cpuStepIndex,
      cpuTotalSteps: this.trace.length,
      phase: this.phase,
    };
  }

  /**
   * Advances the round's safety clock, which is the only thing time still does here.
   */
  update(deltaMs: number): void {
    if (this.phase !== "playing") return;

    this.elapsedMs += deltaMs;

    // the only thing time can do here is call the round off, since the opponent moves when the
    // player moves. the cap exists so nobody can occupy a booth laptop indefinitely.
    if (this.elapsedMs >= this.config.roundMs) {
      this.phase = "lost";
    }
  }

  /**
   * Asks which of two positions holds the larger crate, at the price of one operation.
   *
   * This is the only way the player is told anything about the shelf, and it costs what an exchange
   * costs, which is what makes asking a worse question than necessary an actual mistake.
   */
  compare(i: number, j: number): void {
    if (!this.canOperate(i, j)) return;

    this.lastComparison = { a: i, b: j, aIsLarger: this.crates[i] > this.crates[j] };
    this.comparisons += 1;
    this.letOpponentMove();
  }

  /**
   * Exchanges two crates, at the price of one operation.
   *
   * A drag dropped off the shelf or onto the crate it started from is ordinary player behaviour
   * rather than an error, so an illegal call is silently refused instead of throwing.
   */
  swap(i: number, j: number): void {
    if (!this.canOperate(i, j)) return;

    [this.crates[i], this.crates[j]] = [this.crates[j], this.crates[i]];
    this.playerSwaps += 1;
    this.rememberThrough(i, j);

    // the win lands the moment the shelf is ordered, even though the player cannot see that it is,
    // and it is checked before the opponent's reply so a final move cannot be beaten to the line
    if (isAscending(this.crates)) {
      this.phase = "won";
      return;
    }

    this.letOpponentMove();
  }

  /**
   * Reports the margin over the opponent, which is how much work it had left when the player won.
   *
   * A loss scores zero rather than a negative number, so a beaten player and a winning player sit on
   * the same leaderboard without the scale being distorted by how badly a round went.
   */
  result(): GameResult {
    const cpuStepsRemaining = this.trace.length - this.cpuStepIndex;
    const won = this.phase === "won";

    return {
      gameId: "sort-rush",
      score: won ? cpuStepsRemaining : 0,
      stats: {
        cpuStepsRemaining,
        operations: this.comparisons + this.playerSwaps,
        comparisons: this.comparisons,
        playerSwaps: this.playerSwaps,
        elapsedMs: Math.min(this.elapsedMs, this.config.roundMs),
        won: won ? 1 : 0,
      },
    };
  }

  /**
   * The opponent's shelf as it stood after a given number of its own steps, and the step it was
   * about to take, so its whole run can be played back once the round is over.
   *
   * The core answers this rather than handing its trace out, because replaying a trace is arithmetic
   * about the game and the scene has no business doing arithmetic.
   */
  opponentAt(step: number): { crates: readonly number[]; step: SortStep | null } {
    const bounded = Math.max(0, Math.min(Math.floor(step), this.trace.length));

    return {
      crates: replayTrace(this.deal, this.trace.slice(0, bounded)),
      step: this.trace[bounded] ?? null,
    };
  }

  /**
   * How far the opponent has got, which is exactly how many operations the player has spent.
   *
   * Reading it off the player's own count rather than keeping a second counter means the two can
   * never drift apart, and it makes the bar on screen honest: what it shows is the budget left.
   */
  private get cpuStepIndex(): number {
    return Math.min(this.comparisons + this.playerSwaps, this.trace.length);
  }

  /**
   * The opponent's shelf as it stands right now, rebuilt by replaying its trace up to where it is.
   *
   * The opponent is exposed as an array rather than only as a step count because a race against
   * something nobody can watch is not a race. Replaying costs one pass over at most a few dozen
   * steps, which is cheaper than keeping a second mutable array in step with the index.
   */
  private get cpuCrates(): readonly number[] {
    return replayTrace(this.deal, this.trace.slice(0, this.cpuStepIndex));
  }

  /**
   * Whether an operation naming these two positions is allowed to happen at all.
   */
  private canOperate(i: number, j: number): boolean {
    if (this.phase !== "playing") return false;
    return this.isIndex(i) && this.isIndex(j) && i !== j;
  }

  /**
   * Keeps the last answer honest after an exchange has moved the crates it was about.
   *
   * An answer names positions rather than crates, so moving a crate can make it a lie. Exchanging
   * exactly the pair that was asked about simply reverses the answer, and the player sees the two
   * colours trade places, which is also the clearest possible confirmation that the swap happened.
   * An exchange touching only one of the two positions destroys the answer instead, because what
   * arrived has never been compared with anything.
   */
  private rememberThrough(i: number, j: number): void {
    const answer = this.lastComparison;
    if (!answer) return;

    const sameNames = (answer.a === i && answer.b === j) || (answer.a === j && answer.b === i);

    if (sameNames) {
      this.lastComparison = { ...answer, aIsLarger: !answer.aIsLarger };
      return;
    }

    if ([i, j].includes(answer.a) || [i, j].includes(answer.b)) {
      this.lastComparison = null;
    }
  }

  /**
   * Gives the opponent its reply, and ends the round if that was the last step it needed.
   */
  private letOpponentMove(): void {
    if (this.cpuStepIndex >= this.trace.length) {
      this.phase = "lost";
    }
  }

  /**
   * Builds a starting shelf of distinct values that is never already in order.
   *
   * Values are drawn without replacement so they are all distinct, which means reversing an
   * accidentally sorted deal is guaranteed to fix it. Handing a player a finished shelf would end
   * the round before it began, and they could not even see why.
   */
  private dealCrates(rng: Rng): number[] {
    const pool = [];
    for (let value = this.config.minCrateValue; value <= this.config.maxCrateValue; value += 1) {
      pool.push(value);
    }

    const dealt = shuffle(pool, rng).slice(0, this.config.crateCount);

    return isAscending(dealt) ? dealt.reverse() : dealt;
  }

  private isIndex(index: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < this.crates.length;
  }
}

function isAscending(values: readonly number[]): boolean {
  return values.every((value, index) => index === 0 || values[index - 1] <= value);
}
