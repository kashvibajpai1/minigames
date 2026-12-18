/**
 * The pure simulation of one race, computed before anybody watches it.
 *
 * A race is decided the moment it is set up: every racer's finish time is its cost at the input size,
 * with no constant factor anywhere, and the rest is playback. Returning the whole run as a sampled
 * timeline rather than stepping a live simulation is the same shape Sort Rush uses for its opponent,
 * and it is what will let the cute character animations be added later as a purely visual change,
 * since the scene will already have every racer's progress at every moment.
 */

import type { Racer } from "./config.ts";

/**
 * Every racer's progress at one moment, as a fraction of the distance covered.
 */
export type RaceSample = {
  readonly elapsed: number;
  readonly progress: Readonly<Record<string, number>>;
};

export type RaceResult = {
  /** Racer identifiers in finishing order, so the first is the winner. */
  readonly order: readonly string[];
  readonly timeline: readonly RaceSample[];
  readonly finishTimes: Readonly<Record<string, number>>;
};

/**
 * Runs a race and returns its outcome together with a playback timeline.
 *
 * Progress is linear in time on purpose. A racer that accelerated would look better but would be a
 * lie: what is being raced is total work, not speed at a moment, and a player reading the shape of
 * the curve should not learn something false from it.
 *
 * The timeline is normalised so the slowest racer reaches the finish exactly at the end, which is
 * what lets a race whose real finish time runs into the millions still be watched in four seconds.
 * One consequence is worth stating: the input size cannot change who wins, only how far apart they
 * finish, because the ordering of the finish times is the ordering of the cost functions.
 */
export function simulateRace(
  racers: readonly Racer[],
  n: number,
  playbackMs: number,
  sampleIntervalMs: number,
): RaceResult {
  const finishTimes = Object.fromEntries(racers.map((racer) => [racer.id, racer.cost(n)]));

  const order = [...racers]
    .sort((a, b) => finishTimes[a.id] - finishTimes[b.id] || a.id.localeCompare(b.id))
    .map((racer) => racer.id);

  const slowest = Math.max(...Object.values(finishTimes));
  const samples = Math.max(1, Math.round(playbackMs / sampleIntervalMs));

  const timeline = Array.from({ length: samples + 1 }, (_, step) => {
    const elapsed = step / samples;

    return {
      elapsed,
      progress: Object.fromEntries(
        racers.map((racer) => [
          racer.id,
          Math.min(1, slowest === 0 ? 1 : (elapsed * slowest) / finishTimes[racer.id]),
        ]),
      ),
    };
  });

  return { order, timeline, finishTimes };
}

/**
 * The racer whose cost grows most slowly, measured by making the input large.
 *
 * Growth rate is a claim about what happens as the input grows, so it is read at a large input rather
 * than at any one race's own. This exists so that a race can be checked for being decided by growth:
 * whatever input it is run at, this is the racer that has to win it.
 */
export function slowestGrowing(racers: readonly Racer[], probeN: number): string {
  return [...racers].sort((a, b) => a.cost(probeN) - b.cost(probeN))[0].id;
}
