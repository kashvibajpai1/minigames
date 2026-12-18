/**
 * The furniture every game screen is built out of, so that four games look like one arcade.
 *
 * Each scene had grown its own flat rectangles, its own overlay, and its own idea of what a button
 * looks like. The result was four screens that were readable and had no presence at all: correct
 * shapes on a black field. What was missing was not art, it was the ordinary structure a screen has,
 * which is a backdrop with some depth in it, panels that sit on top of that backdrop, and controls
 * that look pressable.
 *
 * None of it is a sprite. Everything here is rectangles and lines, drawn the way the tiles are drawn:
 * hard edges, no blur, one ink colour for every outline, and depth implied by a solid offset shadow
 * rather than by a gradient. That is what makes a screen match the pixel art around it instead of
 * looking like a website that happens to be inside a cabinet.
 */

import type { Scene } from "phaser";
import { MEANING, SURFACE, TEXT } from "./palette.ts";

/** The one outline colour, shared with the room's tiles so every edge in the project matches. */
export const INK = 0x08121c;

const SHADOW_OFFSET = 4;
const GRID = 32;

/**
 * Draws the ground every screen sits on: a grid, a vignette, and a scanline wash.
 *
 * Call this first in `create`, before anything else, because it is drawn in order and everything
 * else belongs on top of it. It costs three objects regardless of the size of the screen.
 *
 * The grid is what stops a dark screen reading as an empty void, and it does it without competing,
 * because it is two shades away from the background and made of single pixel lines.
 */
export function drawBackdrop(scene: Scene): void {
  const { width, height } = scene.scale;

  scene.add.rectangle(width / 2, height / 2, width, height, SURFACE.screen);

  const grid = scene.add.graphics();
  grid.lineStyle(1, SURFACE.inert, 0.55);

  for (let x = GRID; x < width; x += GRID) {
    grid.lineBetween(x, 0, x, height);
  }
  for (let y = GRID; y < height; y += GRID) {
    grid.lineBetween(0, y, width, y);
  }

  // a darker frame around the edge, which focuses the middle without dimming anything drawn there
  const vignette = scene.add.graphics();
  for (const [inset, alpha] of [
    [0, 0.5],
    [4, 0.34],
    [8, 0.2],
    [12, 0.1],
  ]) {
    vignette.lineStyle(4, 0x000000, alpha);
    vignette.strokeRect(inset + 2, inset + 2, width - inset * 2 - 4, height - inset * 2 - 4);
  }
}

/**
 * A panel: a hard bordered slab with a solid shadow under it, which is the site's window in a scene.
 *
 * Returns the body so a caller can keep drawing into it or move it. The shadow is drawn as a separate
 * offset rectangle rather than as a blur, because a blurred shadow next to pixel art immediately
 * looks like two different pictures.
 */
export function panel(
  scene: Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  accent: number = SURFACE.edge,
): Phaser.GameObjects.Container {
  const body = scene.add.rectangle(0, 0, width, height, SURFACE.inert).setStrokeStyle(2, accent);

  return scene.add.container(x, y, [
    scene.add.rectangle(SHADOW_OFFSET, SHADOW_OFFSET, width, height, INK).setAlpha(0.75),
    body,
    // one lit line along the top edge, which is the difference between a slab and a lit panel
    scene.add.rectangle(0, -height / 2 + 3, width - 8, 2, accent).setAlpha(0.5),
  ]);
}

/**
 * A panel wearing a title bar, for anything that is a window rather than a surface.
 */
export function titledPanel(
  scene: Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  accent: number = MEANING.interface,
): Phaser.GameObjects.Container {
  const container = panel(scene, x, y, width, height, accent);

  container.add([
    scene.add.rectangle(0, -height / 2 + 13, width - 4, 24, SURFACE.inertLit),
    scene.add.rectangle(0, -height / 2 + 25, width - 4, 2, accent).setAlpha(0.6),
    scene.add
      .text(0, -height / 2 + 13, title, { fontSize: "13px", color: hex(accent) })
      .setOrigin(0.5),
  ]);

  return container;
}

/**
 * A pressable control that looks pressable: bordered, shadowed, and lit in the interface colour.
 *
 * It is a container rather than a rectangle with some text near it, so that showing and hiding a
 * button is one call and cannot leave its own label behind on screen. The caller wires the behaviour
 * onto the returned container, because what a button does is a rule and rules do not belong in a file
 * about how screens look.
 */
export function button(
  scene: Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  accent: number = MEANING.interface,
): Phaser.GameObjects.Container {
  const face = scene.add.rectangle(0, 0, width, height, SURFACE.inertLit).setStrokeStyle(2, accent);

  const caption = scene.add
    .text(0, 0, text, { fontSize: "15px", color: hex(accent) })
    .setOrigin(0.5);

  const container = scene.add.container(x, y, [
    scene.add.rectangle(3, 3, width, height, INK).setAlpha(0.8),
    face,
    caption,
  ]);

  container.setSize(width, height).setInteractive({ useHandCursor: true });
  container.on("pointerover", () => face.setFillStyle(SURFACE.edge));
  container.on("pointerout", () => face.setFillStyle(SURFACE.inertLit));
  container.setData("caption", caption);

  return container;
}

/**
 * Rewrites the words on anything built here that has words, which is buttons and headings.
 *
 * The text object is fetched from the container's own data rather than by reaching into its children
 * by index, because an index is a promise about the order things were added in, and that is exactly
 * the kind of promise a later edit breaks silently.
 *
 * It also refuses to reassign the same string. Setting a Phaser text re-renders it to a texture, and
 * doing that every frame is what made the Sort Rush countdown stutter.
 */
export function setCaption(container: Phaser.GameObjects.Container, text: string): void {
  const caption = container.getData("caption") as Phaser.GameObjects.Text | undefined;

  if (caption && caption.text !== text) caption.setText(text);
}

/**
 * The strip along the top of a screen that carries the round's numbers.
 *
 * It is a panel rather than floating text because a number with nothing behind it reads as debug
 * output, and because a strip gives every game the same place to look for how they are doing.
 */
export function hudBar(scene: Scene, height = 34): Phaser.GameObjects.Rectangle {
  const bar = scene.add.rectangle(scene.scale.width / 2, height / 2, scene.scale.width, height, SURFACE.inert);
  scene.add.rectangle(scene.scale.width / 2, height, scene.scale.width, 2, SURFACE.edge);

  return bar;
}

/**
 * The wash drawn over a screen while a card is showing, which dims the game without hiding it.
 *
 * Leaving the game faintly visible behind a result matters: it is the difference between a pause and
 * a page change, and a player who can still see the board understands that they are looking at what
 * just happened rather than at something new.
 */
export function dimmer(scene: Scene): Phaser.GameObjects.Rectangle {
  return scene.add
    .rectangle(scene.scale.width / 2, scene.scale.height / 2, scene.scale.width, scene.scale.height, SURFACE.screen)
    .setAlpha(0.9);
}

/**
 * The title on a rules or result card, which has to be unmistakably a title.
 *
 * Every intro screen had its game's name as the first line of the same block of body text, in the
 * same size and the same colour, so a card read as one undifferentiated paragraph and a player had
 * nothing to look at first. A heading is bigger, tracked out, in the brand colour, and separated from
 * the body by a rule, which is three signals rather than one and costs nothing.
 */
export function heading(
  scene: Scene,
  x: number,
  y: number,
  text: string,
  accent: number = MEANING.focus,
): Phaser.GameObjects.Container {
  const caption = scene.add
    .text(0, 0, text, { fontSize: "30px", color: hex(accent), align: "center" })
    .setOrigin(0.5);

  /*
    The rule under the title belongs to the title, so it is a child rather than a loose rectangle
    drawn nearby. The first version returned only the text and left the rule on the display list,
    which meant hiding the card left a gold line lying across every game for the whole round.
  */
  const container = scene.add.container(x, y, [
    scene.add.rectangle(0, 26, 190, 2, accent).setAlpha(0.55),
    caption,
  ]);

  container.setData("caption", caption);

  return container;
}

/**
 * Text in the project's voice, which is one size scale and one set of colours across four games.
 */
export function label(
  scene: Scene,
  x: number,
  y: number,
  content: string,
  size = 16,
  colour: string = TEXT.ink,
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, content, { fontSize: `${size}px`, color: colour, align: "center", lineSpacing: 6 })
    .setOrigin(0.5);
}

/**
 * Turns a Phaser colour number into the CSS string its text objects insist on.
 */
export function hex(colour: number): string {
  return `#${colour.toString(16).padStart(6, "0")}`;
}
