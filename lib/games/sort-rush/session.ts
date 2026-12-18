/**
 * A whole visit to Sort Rush, which is three rounds against progressively better algorithms.
 *
 * The round is its own object and knows nothing about the ones either side of it, so a single round
 * can be played on its own without inheriting any of this. What this adds is the shape of
 * a visit: the rules are read, a countdown runs, a round is played, its outcome is read, and the
 * player asks for the next one when they are ready.
 *
 * The waiting belongs here rather than in the scene because it decides when a round's clock is
 * allowed to run. A countdown drawn by the scene while the core was already counting down would
 * quietly cost the player the first few seconds of every round.
 */

import type { Rng } from "../../../utils/rng.ts";
import { COUNTDOWN_MS, type SortRushConfig } from "./config.ts";
import { SortRushCore, type SortRushState } from "./logic.ts";
import type { SortStep } from "./trace.ts";
import { markOutOfPerfect } from "../score.ts";
import type { GameResult } from "../types.ts";

/**
 * The margin, summed over three rounds, that counts as a flawless visit.
 *
 * Measured against a player working systematically, the three opponents cost about 23, 26 and 24
 * operations while a careful human costs about 18, 25 and 33. Beating all three by ten steps apiece is
 * therefore a genuinely excellent visit rather than an arbitrary round number.
 */
const PERFECT_RUN = 30;

/**
 * Where a visit currently is.
 *
 * `rules` and `roundOver` both wait for the player to press on, which is what `proceed` is for.
 * `countdown` and `playing` both advance on their own with time.
 */
export type SessionPhase = "rules" | "countdown" | "playing" | "roundOver" | "finished";

export type SortRushSessionState = {
  readonly round: SortRushState;
  readonly roundIndex: number;
  readonly totalRounds: number;
  readonly algorithm: SortRushConfig["algorithm"];
  readonly totalScore: number;
  readonly roundsWon: number;
  readonly countdownMs: number;
  readonly isLastRound: boolean;
  readonly phase: SessionPhase;
};

export class SortRushSession {
  private readonly configs: readonly SortRushConfig[];
  private readonly rng: Rng;

  private core: SortRushCore;
  private roundIndex = 0;
  private totalScore = 0;
  private roundsWon = 0;
  private countdownMs = 0;
  private phase: SessionPhase = "rules";

  constructor(configs: readonly SortRushConfig[], rng: Rng) {
    if (configs.length === 0) {
      throw new Error("Sort Rush needs at least one round to play.");
    }

    this.configs = configs;
    this.rng = rng;
    this.core = new SortRushCore(configs[0], rng);
  }

  get state(): SortRushSessionState {
    return {
      round: this.core.state,
      roundIndex: this.roundIndex,
      totalRounds: this.configs.length,
      algorithm: this.configs[this.roundIndex].algorithm,
      totalScore: this.totalScore,
      roundsWon: this.roundsWon,
      countdownMs: this.countdownMs,
      isLastRound: this.roundIndex === this.configs.length - 1,
      phase: this.phase,
    };
  }

  /**
   * The player pressing on, which is the only thing that leaves a waiting phase.
   *
   * Reading the rules and reading a result are both untimed on purpose. A booth player should be
   * able to take as long as they like over the instructions and over what just happened, and the
   * clock should only ever run while they are actually playing.
   */
  proceed(): void {
    if (this.phase === "rules") {
      this.startCountdown();
      return;
    }

    if (this.phase !== "roundOver") return;

    if (this.roundIndex + 1 >= this.configs.length) {
      this.phase = "finished";
      return;
    }

    this.roundIndex += 1;
    this.core = new SortRushCore(this.configs[this.roundIndex], this.rng);
    this.startCountdown();
  }

  /**
   * Advances whichever clock is currently running, and none while the player is reading.
   */
  update(deltaMs: number): void {
    if (this.phase === "countdown") {
      this.countdownMs = Math.max(0, this.countdownMs - deltaMs);
      if (this.countdownMs === 0) this.phase = "playing";
      return;
    }

    if (this.phase !== "playing") return;

    this.core.update(deltaMs);

    if (this.core.state.phase !== "playing") {
      this.endRound();
    }
  }

  /**
   * Asks which of two positions holds the larger crate in the round being played.
   */
  compare(i: number, j: number): void {
    if (this.phase !== "playing") return;

    this.core.compare(i, j);
  }

  /**
   * Exchanges two crates in the round being played, ending the round if that finished the sort.
   */
  swap(i: number, j: number): void {
    if (this.phase !== "playing") return;

    this.core.swap(i, j);

    if (this.core.state.phase !== "playing") {
      this.endRound();
    }
  }

  /**
   * The finished round's opponent at a given point in its run, for replaying it on the result.
   */
  opponentAt(step: number): { crates: readonly number[]; step: SortStep | null } {
    return this.core.opponentAt(step);
  }

  /**
   * Reports the visit as one comparable number, which is the margin summed across every round.
   */
  result(): GameResult {
    return {
      gameId: "sort-rush",
      score: markOutOfPerfect(this.totalScore, PERFECT_RUN),
      stats: {
        stepsSaved: this.totalScore,
        roundsWon: this.roundsWon,
        roundsPlayed: this.phase === "finished" ? this.configs.length : this.roundIndex,
      },
    };
  }

  private startCountdown(): void {
    this.countdownMs = COUNTDOWN_MS;
    this.phase = "countdown";
  }

  private endRound(): void {
    this.totalScore += this.core.result().score;
    if (this.core.state.phase === "won") this.roundsWon += 1;

    this.phase = "roundOver";
  }
}
