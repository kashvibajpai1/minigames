/**
 * A whole visit to Cache Money, which is the rules, a countdown, and one round.
 *
 * The round is its own object and knows nothing about this, so anything wanting the rules on their
 * own gets them without inheriting the waiting. What this adds is that nobody is dropped straight
 * into a live round: the rules stay up until the player is ready, a countdown runs, and only then
 * does the workload start draining.
 *
 * The waiting lives here rather than in the scene because it decides when the round's clock may run.
 * A countdown drawn by the scene while the core was already draining would quietly cost the player
 * the first few requests, and they would never know why they had missed them.
 *
 * This deliberately mirrors `SortRushSession` rather than sharing code with it. That one sequences
 * three rounds and carries a running total, so the only genuinely common part is the six lines of
 * countdown below. `BigORaceSession` later made a third caller and the wrapper was still not written,
 * for the reason recorded there: it would have to hand the scene its round object and could then no
 * longer guard input by phase, which is the one job these sessions do.
 */

import type { Rng } from "../../../utils/rng.ts";
import { COUNTDOWN_MS, type CacheMoneyConfig } from "./config.ts";
import { CacheMoneyCore, type CacheMoneyState } from "./logic.ts";
import type { GameResult } from "../types.ts";

/**
 * Where a visit currently is.
 *
 * `rules` waits for the player, which is what `proceed` is for. `countdown` and `playing` both
 * advance on their own with time.
 */
export type CacheMoneySessionPhase = "rules" | "countdown" | "playing" | "finished";

export type CacheMoneySessionState = {
  readonly round: CacheMoneyState;
  readonly countdownMs: number;
  readonly phase: CacheMoneySessionPhase;
};

export class CacheMoneySession {
  private readonly core: CacheMoneyCore;

  private countdownMs = 0;
  private phase: CacheMoneySessionPhase = "rules";

  constructor(config: CacheMoneyConfig, rng: Rng) {
    this.core = new CacheMoneyCore(config, rng);
  }

  get state(): CacheMoneySessionState {
    return {
      round: this.core.state,
      countdownMs: this.countdownMs,
      phase: this.phase,
    };
  }

  /**
   * The player pressing on from the rules, which is the only thing that starts the countdown.
   *
   * Reading is untimed on purpose. A booth player should be able to take as long as they like over
   * the instructions, and the clock should only ever run once they are actually playing.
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

    if (this.core.state.phase !== "playing") {
      this.phase = "finished";
    }
  }

  /**
   * Lifts a block off the belt into a cache slot, but only once the round is actually live.
   */
  loadIntoCache(slotIndex: number, beltIndex: number): void {
    if (this.phase !== "playing") return;

    this.core.loadIntoCache(slotIndex, beltIndex);
  }

  result(): GameResult {
    return this.core.result();
  }
}
