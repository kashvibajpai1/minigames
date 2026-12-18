/**
 * The one place a Phaser game instance is configured and created.
 *
 * Every game shares the same canvas size, renderer, and background, so that configuration lives
 * here rather than being repeated in five scenes. This module is imported dynamically from the
 * browser only, which is why importing Phaser at the top level is safe here and nowhere else.
 */

// phaser's esm build exposes named exports and no default, so it is imported by name everywhere
import { AUTO, Game } from "phaser";
import type { SceneInitData, SceneModule } from "@/lib/games/types.ts";

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;

/**
 * Creates a running Phaser game inside the given element and starts the supplied scene.
 *
 * The scene is added after the game is constructed rather than through the game config, because
 * only `ScenePlugin.add` accepts the init data that carries the round's `onFinish` callback. The
 * caller owns the returned instance and must call `destroy(true)` when the component unmounts.
 *
 * The init data is whatever the scene being started asks for. Every game scene takes a
 * `SceneInitData`, and the arcade room takes a route callback instead, since it navigates rather
 * than scoring.
 */
export function createGame<Init extends object = SceneInitData>(
  parent: HTMLElement,
  sceneModule: SceneModule,
  init: Init,
): Game {
  const game = new Game({
    type: AUTO,
    parent,
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    // the same void the page is painted in, so the canvas reads as part of the cabinet
    backgroundColor: "#0a0611",
    /*
      Sprites are 32 pixels and must stay hard edged, so textures are sampled nearest neighbour rather
      than smoothed. This also snaps drawing to whole pixels, which is what stops a walking sprite
      shimmering as it crosses fractions of a pixel.
    */
    pixelArt: true,
  });

  game.scene.add("game", sceneModule.GameScene, true, init);

  return game;
}
