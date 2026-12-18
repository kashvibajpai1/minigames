/**
 * The composition root for the scores feature.
 *
 * This is the only file that knows both which storage adapter the service runs against and which
 * games are playable, and it is the only place those two facts meet. The storage decision
 * is made from the presence of `MONGODB_URI` rather than from a mode flag, so a deployment with the
 * variable set talks to Atlas and a fresh clone with no environment at all still runs, plays, and
 * shows scores. Nothing else in the project can tell which adapter it got.
 */

import { GAMES } from "../games/registry.ts";
import { ScoreService } from "./service.ts";
import { MongoScoreStore } from "./mongoStore.ts";
import { MemoryScoreStore, type ScoreStore } from "./store.ts";

/**
 * The store is cached on `globalThis` for the same reason the MongoDB client is, and one more.
 *
 * Next evaluates this module more than once in a single process, because a server component and a
 * route handler are compiled into separate module graphs. Without the cache the in-memory adapter
 * exists twice, so a score posted through the API is invisible to the page that renders the board,
 * and a fresh clone with no database looks broken in a way that is very hard to guess at.
 */
const globalForScores = globalThis as typeof globalThis & {
  witMinigamesScoreStore?: ScoreStore;
};

const store = (globalForScores.witMinigamesScoreStore ??= process.env.MONGODB_URI
  ? new MongoScoreStore()
  : new MemoryScoreStore());

export const scoreService = new ScoreService(store, GAMES);
