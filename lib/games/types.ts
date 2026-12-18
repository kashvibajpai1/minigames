/**
 * Shared types that every minigame agrees on.
 *
 * The contract here is deliberately tiny. A game core knows how to run itself and how to report a
 * single comparable number at the end, and it knows nothing about rendering, networking, or React.
 * Keeping the shared surface this small is what allows each game to be built independently.
 */

import type { Scene } from "phaser";

/**
 * The outcome of one completed round, produced by a game core and consumed by the scores API.
 *
 * The `score` field is the single comparable number that goes on the leaderboard. Anything else
 * worth showing on an end screen, such as accuracy or hit rate, belongs in `stats` so that adding a
 * new statistic never requires changing this type.
 */
export type GameResult = {
  gameId: string;
  score: number;
  stats?: Record<string, number>;
};

/**
 * The data a scene receives when it is started, carrying the callback it uses to report the round.
 *
 * A scene calls `onFinish` exactly once, when the round is over. It never speaks to the network
 * itself, because the component that owns the Phaser instance is the only thing that should know
 * an API exists.
 */
export type SceneInitData = {
  onFinish: (result: GameResult) => void;
};

/**
 * The shape a scene module must export so that the canvas component can start it.
 *
 * Each game's `scene.ts` exports a class named `GameScene` extending `Phaser.Scene`. Requiring a
 * fixed export name keeps the loader in the registry uniform across every game.
 */
export type SceneModule = {
  GameScene: new () => Scene;
};
