/**
 * The single connection to MongoDB Atlas, and the only file in the project that constructs a client.
 *
 * Vercel keeps a warm serverless instance alive across requests but re-evaluates modules on a cold
 * start, so a client constructed per request would open connections far faster than Atlas closes
 * them and would exhaust a free cluster's connection limit. Caching the connect promise on
 * `globalThis` rather than in a module level variable survives the module reloading that happens in
 * development, which is the case a plain module variable gets wrong.
 */

import { MongoClient, type Db } from "mongodb";

export const DATABASE_NAME = "wit-minigames";
export const SCORES_COLLECTION = "scores";

const globalForMongo = globalThis as typeof globalThis & {
  witMinigamesDb?: Promise<Db>;
};

/**
 * Returns the shared database handle, connecting and preparing indexes on the first call.
 *
 * The index is created here rather than by hand in the Atlas console so that a new cluster needs no
 * setup steps that someone has to remember. Creating an index that already exists is a cheap no-op,
 * and this runs once per cold start rather than once per request.
 */
export function connectToDatabase(): Promise<Db> {
  globalForMongo.witMinigamesDb ??= openDatabase();
  return globalForMongo.witMinigamesDb;
}

async function openDatabase(): Promise<Db> {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is not set, so the MongoDB store cannot be used.");
  }

  // without this the driver writes an absent optional field as null, and reads it back as null,
  // which quietly contradicts every `field?:` in our types
  const client = await new MongoClient(uri, { ignoreUndefined: true }).connect();
  const db = client.db(DATABASE_NAME);

  // every read we perform is "top n for this game", and a free cluster caps in-memory sorts
  await db.collection(SCORES_COLLECTION).createIndex({ gameId: 1, score: -1 });

  return db;
}
