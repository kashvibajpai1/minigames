/**
 * The single list of games in this project.
 *
 * Everything that needs to know which games exist reads this file: the navigation bar builds its
 * links from it, the canvas component finds a game's scene through it, and the scores service
 * validates incoming game identifiers against it. Adding a game means adding one entry here, which
 * is the only shared file a new game touches.
 */

import type { SceneModule } from "./types.ts";

/**
 * One playable game, described well enough to link to it and to load it on demand.
 *
 * `loadScene` is written as a literal dynamic import rather than a computed path, because only a
 * literal lets the bundler split each game into its own chunk. Phaser is therefore never part of
 * the initial page download.
 */
export type GameEntry = {
  id: string;
  title: string;
  route: string;
  loadScene: () => Promise<SceneModule>;
};

/**
 * Every playable game, in the order the navigation lists them.
 *
 * Adding a game means adding one entry here, which is the only shared file a new game touches. The
 * entry and the game's folder belong in the same commit, so the list never names something that is
 * not there.
 */
export const GAMES: readonly GameEntry[] = [
  {
    id: "merge-conflict",
    title: "Merge Conflict!",
    route: "/merge-conflict",
    loadScene: () => import("./merge-conflict/scene.ts"),
  },
  {
    id: "sort-rush",
    title: "Sort Rush",
    route: "/sort-rush",
    loadScene: () => import("./sort-rush/scene.ts"),
  },
  {
    id: "cache-money",
    title: "Cache Money",
    route: "/cache-money",
    loadScene: () => import("./cache-money/scene.ts"),
  },
  {
    id: "big-o-race",
    title: "Big-O Race",
    route: "/big-o-race",
    loadScene: () => import("./big-o-race/scene.ts"),
  },
];

/**
 * Finds a game by its identifier, returning undefined when the identifier is not one of ours.
 *
 * Callers are expected to handle the undefined case rather than assume the identifier is valid,
 * because one of the callers is validating untrusted input arriving over HTTP.
 */
export function findGame(gameId: string): GameEntry | undefined {
  return GAMES.find((game) => game.id === gameId);
}
