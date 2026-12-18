/**
 * A whole visit to Big-O Race, which is the rules, a countdown, and one round of races.
 *
 * The round is its own object and knows nothing about this, so anything wanting the races on their
 * own gets them without inheriting the waiting. What this adds is that nobody is dropped straight
 * into a live prediction window with a clock already running against them.
 *
 * The waiting lives here rather than in the scene because it decides when the round's clock may run.
 * A countdown drawn by the scene while the core was already counting down would quietly eat the
 * first seconds of the first prediction, and a player would never work out why they had missed it.
 *
 * This is the third game to want this shape, after Cache Money and Sort Rush, so it is now worth
 * saying why there is no shared wrapper. The three differ in what the player does during a round,
 * and a wrapper generic enough to forward `predict`, `loadIntoCache` and `compare` alike would have
 * to give the scene its round object directly, at which point it can no longer guard those calls by
 * phase, which is the one job worth doing here. What is genuinely common is six lines of countdown.
 */

import type { Rng } from "../../../utils/rng.ts";
import { COUNTDOWN_MS, type BigORaceConfig } from "./config.ts";
import { BigORaceCore, type BigORaceState } from "./logic.ts";
import type { GameResult } from "../types.ts";

export type BigORaceSessionPhase = "rules" | "countdown" | "playing" | "finished";

export type BigORaceSessionState = {
  readonly round: BigORaceState;
  readonly countdownMs: number;
  readonly phase: BigORaceSessionPhase;
};

export class BigORaceSession {
  private readonly core: BigORaceCore;

  private countdownMs = 0;
  private phase: BigORaceSessionPhase = "rules";

  constructor(config: BigORaceConfig, rng: Rng) {
    this.core = new BigORaceCore(config, rng);
  }

  get state(): BigORaceSessionState {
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
   * Records the player's pick, but only once the round is actually live.
   */
  predict(racerId: string): void {
    if (this.phase !== "playing") return;

    this.core.predict(racerId);
  }

  result(): GameResult {
    return this.core.result();
  }
}
