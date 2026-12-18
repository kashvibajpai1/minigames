/**
 * The shape of the booth leaderboard, built from stored scores and the list of playable games.
 *
 * This is a pure function rather than a method on the service because deciding which boards exist,
 * in what order, and under what titles is arithmetic over two lists, and arithmetic over two lists
 * is the easiest thing in the project to get exactly right and to check.
 */

import type { ScoreEntry } from "./types.ts";

/**
 * The little a board needs to know about a game, which is what to call it and how to find it.
 *
 * Deliberately narrower than the registry's `GameEntry`. A leaderboard has no business knowing that
 * a game has a scene to load, and keeping the type structural means a check can pass a literal.
 */
export type LeaderboardGame = {
  readonly id: string;
  readonly title: string;
};

/**
 * One game's slice of the leaderboard, which may legitimately be empty.
 */
export type LeaderboardBoard = {
  readonly gameId: string;
  readonly title: string;
  readonly entries: readonly ScoreEntry[];
};

/**
 * Produces one board per playable game, in the order the games were given.
 *
 * Every registered game appears whether or not anyone has played it, because a board that vanishes
 * when it is empty makes the leaderboard reshuffle itself as scores arrive, and a booth screen that
 * rearranges under a player's gaze is worse than one with a blank row in it. Entries for a game that
 * is not playable are dropped rather than shown, since a game we no longer run is not a game.
 *
 * The entries are passed through in the order given. Ordering them by score is the store's job,
 * because the store is the thing with an index on the score.
 */
export function buildLeaderboard(
  games: readonly LeaderboardGame[],
  entriesByGame: ReadonlyMap<string, readonly ScoreEntry[]>,
): LeaderboardBoard[] {
  return games.map((game) => ({
    gameId: game.id,
    title: game.title,
    entries: entriesByGame.get(game.id) ?? [],
  }));
}
