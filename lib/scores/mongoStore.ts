/**
 * The MongoDB Atlas adapter for the score store, which is the one used in a deployment.
 *
 * It stores an entry as a document shaped exactly like `ScoreEntry`, with no mapping layer, because
 * the entry is already the shape we want to persist and inventing a separate document type would
 * buy nothing. MongoDB's own `_id` is projected away on read so that nothing above this file ever
 * learns which database is behind the port.
 */

import { SCORES_COLLECTION, connectToDatabase } from "../db/mongo.ts";
import type { ScoreStore } from "./store.ts";
import type { ScoreEntry } from "./types.ts";

export class MongoScoreStore implements ScoreStore {
  async add(entry: ScoreEntry): Promise<void> {
    const db = await connectToDatabase();
    await db.collection<ScoreEntry>(SCORES_COLLECTION).insertOne({ ...entry });
  }

  /**
   * Returns a game's leading entries, sorted and limited by the database rather than in memory.
   *
   * The sort matches the compound index created on connection, so this stays an indexed read as the
   * collection grows. Ties are left in whatever order the index yields, because a booth leaderboard
   * has no meaningful answer to which of two equal scores came first.
   */
  async top(gameId: string, limit: number): Promise<ScoreEntry[]> {
    const db = await connectToDatabase();

    return db
      .collection<ScoreEntry>(SCORES_COLLECTION)
      .find<ScoreEntry>({ gameId }, { projection: { _id: 0 }, sort: { score: -1 }, limit })
      .toArray();
  }
}
