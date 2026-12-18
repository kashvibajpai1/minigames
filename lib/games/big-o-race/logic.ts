/**
 * Every rule of a Big-O Race round, with no idea that a screen exists.
 *
 * Five races. Each one shows a set of racers and an input size, gives the player a window to predict
 * the winner, then plays the race back. Every race is simulated at construction, so the round is
 * decided before it starts and the playback is only ever a replay.
 *
 * There is no failure state. A player who predicts wrong five times still finishes with a score,
 * because a booth needs a station nobody bounces off.
 */

import type { Rng } from "../../../utils/rng.ts";
import { shuffle } from "../../../utils/rng.ts";
import type { BigORaceConfig, Race, Racer } from "./config.ts";
import { simulateRace, type RaceResult } from "./race.ts";
import { markOutOfPerfect } from "../score.ts";
import type { GameResult } from "../types.ts";

export type RaceWindow = "predicting" | "playing";
export type BigORacePhase = "playing" | "finished";

/**
 * One race as the player meets it, with the outcome kept out of reach until it has been run.
 */
export type RaceView = {
  readonly racers: readonly Racer[];
  readonly n: number;
  readonly twist: boolean;
};

export type BigORaceState = {
  readonly race: RaceView;
  readonly raceIndex: number;
  readonly totalRaces: number;
  readonly window: RaceWindow;
  readonly windowRemainingMs: number;
  readonly prediction: string | null;
  /** Each racer's progress right now, which is zero until the race is being played back. */
  readonly progress: Readonly<Record<string, number>>;
  /** The winner, revealed only once the prediction window has closed. */
  readonly winner: string | null;
  readonly score: number;
  readonly correct: number;
  readonly phase: BigORacePhase;
};

type RunnableRace = {
  readonly race: Race;
  readonly racers: readonly Racer[];
  readonly result: RaceResult;
};

/**
 * Runs one round of Big-O Race, which is a fixed number of races and always completes.
 */
export class BigORaceCore {
  private readonly config: BigORaceConfig;
  private readonly running: readonly RunnableRace[];

  private raceIndex = 0;
  private window: RaceWindow = "predicting";
  private windowElapsedMs = 0;
  private prediction: string | null = null;
  private scored = false;
  private score = 0;
  private correct = 0;
  private twistsCorrect = 0;
  private phase: BigORacePhase = "playing";

  constructor(config: BigORaceConfig, rng: Rng) {
    this.config = config;
    this.running = shuffle(config.races, rng)
      .slice(0, config.racesPerRound)
      .map((race) => {
        const racers = race.racerIds.map((id) => findRacer(config.racers, id));

        return {
          race,
          racers,
          result: simulateRace(racers, race.n, config.playbackMs, config.sampleIntervalMs),
        };
      });
  }

  get state(): BigORaceState {
    const current = this.current;
    const revealed = this.window === "playing";

    return {
      race: { racers: current.racers, n: current.race.n, twist: current.race.twist },
      raceIndex: this.raceIndex,
      totalRaces: this.running.length,
      window: this.window,
      windowRemainingMs: Math.max(0, this.windowLength - this.windowElapsedMs),
      prediction: this.prediction,
      progress: revealed ? this.sampleNow(current) : zeroProgress(current.racers),
      winner: revealed ? current.result.order[0] : null,
      score: this.score,
      correct: this.correct,
      phase: this.phase,
    };
  }

  /**
   * Advances the round through the prediction window and then the playback of each race.
   *
   * A window's remaining time clamps at zero rather than going negative, and a long frame can carry
   * the round through more than one window at once without losing a scoring step, because scoring
   * happens on the transition rather than on a tick.
   */
  update(deltaMs: number): void {
    if (this.phase === "finished") return;

    this.windowElapsedMs += deltaMs;

    while (this.phase === "playing" && this.windowElapsedMs >= this.windowLength) {
      this.windowElapsedMs -= this.windowLength;
      this.closeWindow();
    }
  }

  /**
   * Records the player's pick, which is accepted once per race and only while predicting.
   *
   * A pick for a racer that is not in this race is refused rather than stored, because the scene is
   * allowed to be wrong about what is on screen and the round is not.
   */
  predict(racerId: string): void {
    if (this.phase !== "playing" || this.window !== "predicting") return;
    if (this.prediction !== null) return;
    if (!this.current.racers.some((racer) => racer.id === racerId)) return;

    this.prediction = racerId;
  }

  /**
   * Reports correct predictions as the score, with the twists called out separately.
   */
  result(): GameResult {
    return {
      gameId: "big-o-race",
      score: markOutOfPerfect(this.score, this.perfectRun),
      stats: {
        points: this.score,
        correct: this.correct,
        racesRun: this.phase === "finished" ? this.running.length : this.raceIndex,
        twistsCorrect: this.twistsCorrect,
      },
    };
  }

  /**
   * Calling every race correctly, twists included, which is what a thousand means at this machine.
   *
   * It is computed from the races actually drawn rather than from a constant, so changing how many
   * races a round holds, or how many of them twist, cannot quietly make a perfect run unreachable.
   */
  private get perfectRun(): number {
    return this.running.reduce(
      (total, entry) =>
        total + this.config.pointsPerCorrect + (entry.race.twist ? this.config.twistBonus : 0),
      0,
    );
  }

  private get current(): RunnableRace {
    return this.running[Math.min(this.raceIndex, this.running.length - 1)];
  }

  private get windowLength(): number {
    return this.window === "predicting" ? this.config.predictMs : this.config.playbackMs;
  }

  /**
   * Ends whichever window has just run out, scoring the prediction as the first one closes.
   */
  private closeWindow(): void {
    if (this.window === "predicting") {
      this.scorePrediction();
      this.window = "playing";
      return;
    }

    this.window = "predicting";
    this.prediction = null;
    this.scored = false;
    this.raceIndex += 1;

    if (this.raceIndex >= this.running.length) {
      this.raceIndex = this.running.length - 1;
      this.phase = "finished";
    }
  }

  /**
   * Settles the current race's prediction, once.
   *
   * A closed window with nothing predicted counts as wrong and the round carries on, because nagging
   * a player who is still reading the labels would be worse than moving them along.
   */
  private scorePrediction(): void {
    if (this.scored) return;
    this.scored = true;

    const { result, race } = this.current;
    if (this.prediction === null) return;

    // a tie is the game's own doing, so either of the tied racers counts
    const best = result.finishTimes[result.order[0]];
    const won = result.finishTimes[this.prediction] === best;
    if (!won) return;

    this.score += this.config.pointsPerCorrect + (race.twist ? this.config.twistBonus : 0);
    this.correct += 1;
    if (race.twist) this.twistsCorrect += 1;
  }

  /**
   * Where the racers have got to, read off the timeline at the elapsed fraction of the playback.
   */
  private sampleNow(current: RunnableRace): Record<string, number> {
    const { timeline } = current.result;
    const through = Math.min(1, this.windowElapsedMs / this.config.playbackMs);
    const at = Math.min(timeline.length - 1, Math.round(through * (timeline.length - 1)));

    return { ...timeline[at].progress };
  }
}

function findRacer(racers: readonly Racer[], id: string): Racer {
  const racer = racers.find((entry) => entry.id === id);
  if (!racer) throw new Error(`Big-O Race has no racer called ${id}.`);

  return racer;
}

function zeroProgress(racers: readonly Racer[]): Record<string, number> {
  return Object.fromEntries(racers.map((racer) => [racer.id, 0]));
}
