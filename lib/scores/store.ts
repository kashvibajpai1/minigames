/**
 * Storage for accepted scores, expressed as a port with an in-memory adapter behind it.
 *
 * The interface exists because storage is the one boundary in this project that we do not own.
 * Everything above it depends on `ScoreStore` and never on a concrete implementation, so choosing
 * between the in-memory adapter and the MongoDB one is a decision the composition root makes and
 * nothing else in the project can observe.
 *
 * The methods are asynchronous because the MongoDB adapter cannot be anything else. The in-memory
 * adapter has no real work to await, and pays a resolved promise for the privilege of satisfying
 * the same port, which is the correct trade when the alternative is two different call shapes.
 */

import type { ScoreEntry } from "./types.ts";

export interface ScoreStore {
  add(entry: ScoreEntry): Promise<void>;
  top(gameId: string, limit: number): Promise<ScoreEntry[]>;
}

/**
 * Keeps scores in a map of game identifier to a list held in descending score order.
 *
 * Insertion sorts on write rather than on read, because a booth leaderboard is read far more often
 * than it is written and the lists are short enough that the cost never matters.
 *
 * This adapter is not a stepping stone to be deleted. It is what the checks run against, so that
 * `yarn test` needs no cluster, no network, and no credentials, and it is what a fresh clone runs
 * against so that the project starts with no setup at all.
 */
export class MemoryScoreStore implements ScoreStore {
  private readonly byGame = new Map<string, ScoreEntry[]>();

  async add(entry: ScoreEntry): Promise<void> {
    const entries = this.byGame.get(entry.gameId) ?? [];
    const index = entries.findIndex((existing) => existing.score < entry.score);

    if (index === -1) {
      entries.push(entry);
    } else {
      entries.splice(index, 0, entry);
    }

    this.byGame.set(entry.gameId, entries);
  }

  async top(gameId: string, limit: number): Promise<ScoreEntry[]> {
    return (this.byGame.get(gameId) ?? []).slice(0, limit);
  }
}
