/**
 * A whole visit to Merge Conflict, which is the rules, a countdown, and one round.
 *
 * The round is its own object and knows nothing about this, so the rules can still be exercised on
 * their own. What this adds is that nobody is dropped into a live sixty second clock while they are
 * still reading what the game wants from them.
 *
 * The waiting lives here rather than in the scene for the same reason it does in the other three
 * games: it decides when the round's clock may run. A countdown drawn by the scene while the core was
 * already counting down would quietly eat the first seconds of the round, and a player would never
 * work out why they had less time than the game said.
 */

import type { Rng } from "../../../utils/rng.ts";
import { COUNTDOWN_MS, type MergeConflictConfig, type ConflictSide } from "./config.ts";
import { MergeConflictCore, type MergeConflictState } from "./logic.ts";
import type { GameResult } from "../types.ts";

export type MergeConflictSessionPhase = "rules" | "countdown" | "playing" | "finished";

export type MergeConflictSessionState = {
  readonly round: MergeConflictState;
  readonly countdownMs: number;
  readonly phase: MergeConflictSessionPhase;
};

export class MergeConflictSession {
  private readonly core: MergeConflictCore;

  private countdownMs = 0;
  private phase: MergeConflictSessionPhase = "rules";

  constructor(config: MergeConflictConfig, rng: Rng) {
    this.core = new MergeConflictCore(config, rng);
  }

  get state(): MergeConflictSessionState {
    return {
      round: this.core.state,
      countdownMs: this.countdownMs,
      phase: this.phase,
    };
  }

  /**
   * The player pressing on from the rules, which is the only thing that starts the countdown.
   */
  proceed(): void {
    if (this.phase !== "rules") return;

    this.countdownMs = COUNTDOWN_MS;
    this.phase = "countdown";
  }

  /**
   * Advances whichever clock is running, and none while the player is reading.
   */
  update(deltaMs: number): void {
    if (this.phase === "countdown") {
      this.countdownMs = Math.max(0, this.countdownMs - deltaMs);
      if (this.countdownMs === 0) this.phase = "playing";
      return;
    }

    if (this.phase !== "playing") return;

    this.core.update(deltaMs);

    if (this.core.state.phase === "finished") {
      this.phase = "finished";
    }
  }

  /**
   * Records the player's choice, but only once the round is actually live.
   */
  choose(side: ConflictSide): void {
    if (this.phase !== "playing") return;

    this.core.choose(side);
  }

  result(): GameResult {
    return this.core.result();
  }
}
