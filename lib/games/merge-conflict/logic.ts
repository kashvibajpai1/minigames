/**
 * Every rule of a Merge Conflict round, with no idea that a screen exists.
 *
 * This file imports nothing from Phaser, reads no clock, touches no DOM, and generates no unseeded
 * randomness. Time arrives as a number through `update`, choices arrive through `choose`, and the
 * result leaves through `result`. That is what lets the whole game be exercised by a plain assert,
 * and what will let the scene be rewritten in the frontend pass without a rule changing.
 */

import type { Rng } from "../../../utils/rng.ts";
import { shuffle } from "../../../utils/rng.ts";
import type { ConflictCard, ConflictSide, MergeConflictConfig } from "./config.ts";
import { markOutOfPerfect } from "../score.ts";
import type { GameResult } from "../types.ts";

/**
 * The number of correct calls that counts as a flawless minute, which is what a thousand means here.
 *
 * Twenty is a card every three seconds for the whole round, sustained and without a wrong answer. It
 * is reachable by somebody who already knows the material and out of reach by guessing, which is what
 * a target on a shared leaderboard has to be.
 */
const PERFECT_RUN = 20;

export type MergeConflictPhase = "playing" | "finished";

/**
 * What the player just did, kept only long enough for the scene to show it.
 *
 * The core owns this rather than the scene owning a timer, because how long feedback lasts is a
 * tunable rule of the game and everything tunable belongs on this side of the split.
 */
export type ConflictFeedback = {
  readonly chosen: ConflictSide;
  readonly wasCorrect: boolean;
  readonly remainingMs: number;
};

export type MergeConflictState = {
  readonly card: ConflictCard;
  readonly remainingMs: number;
  readonly score: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly answered: number;
  readonly correct: number;
  readonly feedback: ConflictFeedback | null;
  readonly phase: MergeConflictPhase;
};

/**
 * Runs one sixty second round of Merge Conflict.
 *
 * The round has no failure state on purpose, which makes this the friendliest station at the booth.
 * The only way it ends is the clock reaching zero.
 */
export class MergeConflictCore {
  private readonly config: MergeConflictConfig;
  private readonly rng: Rng;

  private order: ConflictCard[];
  private position = 0;
  private remainingMs: number;
  private score = 0;
  private streak = 0;
  private bestStreak = 0;
  private answered = 0;
  private correct = 0;
  private feedback: ConflictFeedback | null = null;
  private phase: MergeConflictPhase = "playing";

  constructor(config: MergeConflictConfig, rng: Rng) {
    if (config.deck.length === 0) {
      throw new Error("Merge Conflict needs at least one card in its deck.");
    }

    this.config = config;
    this.rng = rng;
    this.remainingMs = config.roundMs;
    this.order = this.buildOrder();
  }

  get state(): MergeConflictState {
    return {
      card: this.order[this.position],
      remainingMs: this.remainingMs,
      score: this.score,
      streak: this.streak,
      bestStreak: this.bestStreak,
      answered: this.answered,
      correct: this.correct,
      feedback: this.feedback,
      phase: this.phase,
    };
  }

  /**
   * Advances the round by the elapsed time, ending it once the clock runs out.
   *
   * The clock clamps at zero rather than going negative, because a player mashing the pointer as a
   * long frame lands is ordinary behaviour and not something to guard against with an exception.
   */
  update(deltaMs: number): void {
    if (this.phase === "finished") return;

    this.remainingMs = Math.max(0, this.remainingMs - deltaMs);

    if (this.feedback) {
      const remaining = this.feedback.remainingMs - deltaMs;
      this.feedback = remaining > 0 ? { ...this.feedback, remainingMs: remaining } : null;
    }

    if (this.remainingMs === 0) {
      this.phase = "finished";
    }
  }

  /**
   * Resolves the current card with the player's answer and moves on to the next one.
   *
   * A wrong answer costs the streak and nothing else. There is no penalty to the score, because a
   * stranger who guesses wrong twice should still want a third go.
   */
  choose(side: ConflictSide): void {
    if (this.phase === "finished") return;

    const wasCorrect = side === this.order[this.position].correct;

    this.answered += 1;

    if (wasCorrect) {
      this.score += this.pointsFor(this.streak);
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.correct += 1;
    } else {
      this.streak = 0;
    }

    this.feedback = { chosen: side, wasCorrect, remainingMs: this.config.feedbackMs };
    this.advance();
  }

  /**
   * Reports the round as the single comparable number the leaderboard wants, plus context.
   */
  result(): GameResult {
    return {
      gameId: "merge-conflict",
      score: markOutOfPerfect(this.correct, PERFECT_RUN),
      stats: {
        points: this.score,
        correct: this.correct,
        answered: this.answered,
        accuracy: this.answered === 0 ? 0 : Math.round((this.correct / this.answered) * 100),
        bestStreak: this.bestStreak,
      },
    };
  }

  /**
   * Orders the deck by ascending band, shuffling within each band but never across them.
   *
   * Shuffling the whole deck would eventually open a round with a trap card, which loses the
   * player before they have understood what the game is asking. Bands keep the first few free.
   */
  private buildOrder(): ConflictCard[] {
    const bands = [...new Set(this.config.deck.map((card) => card.band))].sort((a, b) => a - b);

    return bands.flatMap((band) =>
      shuffle(
        this.config.deck.filter((card) => card.band === band),
        this.rng,
      ),
    );
  }

  /**
   * Moves to the next card, reshuffling once the deck runs out rather than ending the round.
   */
  private advance(): void {
    this.position += 1;

    if (this.position >= this.order.length) {
      this.order = this.buildOrder();
      this.position = 0;
    }
  }

  /**
   * Scores one correct answer, worth more the longer the streak already running, up to the cap.
   */
  private pointsFor(streakBefore: number): number {
    const multiplier = Math.min(
      1 + streakBefore * this.config.streakBonusPerStep,
      this.config.maxStreakMultiplier,
    );

    return Math.round(this.config.pointsPerCorrect * multiplier);
  }
}
