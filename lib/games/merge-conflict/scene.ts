/**
 * The Phaser scene for Merge Conflict, drawn as the conflict a code host actually shows you.
 *
 * There is no rule in this file. It builds its objects once, hands every tap to the session as a
 * named choice, feeds the frame delta back in, and then reads the state and writes it onto the screen.
 *
 * The presentation is deliberately literal. A real conflict arrives as a file with two versions of
 * the same lines fenced between `<<<<<<< HEAD`, `=======` and `>>>>>>>`, and a player who has never
 * seen one before should leave the booth able to recognise it. So the screen is an editor: a tab with
 * a filename, line numbers down a gutter, and the two sides tinted the way a diff tints them, one
 * colour for what is already on the branch and another for what is arriving.
 *
 * The colours come from the shared palette rather than from any real host's, because the booth has
 * one visual language and a screen borrowing another product's exact greens would look like a
 * screenshot pasted into the cabinet.
 */

import { Scene } from "phaser";
import { MERGE_CONFLICT_CONFIG, type ConflictSide } from "./config.ts";
import { MergeConflictSession } from "./session.ts";
import { createRng } from "../../../utils/rng.ts";
import { MEANING, SURFACE, TEXT } from "../palette.ts";
import { button, dimmer, drawBackdrop, heading, hex, hudBar, panel, setCaption } from "../chrome.ts";
import type { SceneInitData } from "../types.ts";

const EDITOR_TOP = 78;
const EDITOR_LEFT = 60;
const EDITOR_WIDTH = 840;
const GUTTER = 34;

const INTENT_Y = 112;
const CONFLICT_TOP = 152;
const SIDE_HEIGHT = 118;
const MARKER_HEIGHT = 26;
const REWRITE_Y = 452;
const FEEDBACK_Y = 402;

const RULES = [
  "Two branches changed the same lines, so the merge stopped.",
  "",
  "The comment at the top says what the code should do.",
  "Click the version that does it.",
  "",
  "If neither version is right, click Rewrite.",
];

export class GameScene extends Scene {
  private onFinish!: SceneInitData["onFinish"];
  private session!: MergeConflictSession;
  private finished = false;

  private intentText!: Phaser.GameObjects.Text;
  private leftText!: Phaser.GameObjects.Text;
  private rightText!: Phaser.GameObjects.Text;
  private hudText!: Phaser.GameObjects.Text;
  private feedbackText!: Phaser.GameObjects.Text;
  private leftFill!: Phaser.GameObjects.Rectangle;
  private rightFill!: Phaser.GameObjects.Rectangle;
  private rewriteFill!: Phaser.GameObjects.Rectangle;

  private overlay!: Phaser.GameObjects.Rectangle;
  private overlayCard!: Phaser.GameObjects.Container;
  private overlayTitle!: Phaser.GameObjects.Container;
  private overlayText!: Phaser.GameObjects.Text;
  private countdownText!: Phaser.GameObjects.Text;
  private startButton!: Phaser.GameObjects.Container;

  init(data: SceneInitData) {
    this.onFinish = data.onFinish;
    // the wall clock is the seed, which is the one place in the game randomness is allowed in
    this.session = new MergeConflictSession(MERGE_CONFLICT_CONFIG, createRng(Date.now()));
  }

  create() {
    const centre = this.scale.width / 2;

    drawBackdrop(this);
    hudBar(this);
    this.hudText = this.addText(centre, 17, "", 15);

    this.drawEditorFrame();
    this.intentText = this.addText(centre, INTENT_Y, "", 18, EDITOR_WIDTH - 120);

    this.leftFill = this.drawSide(CONFLICT_TOP, "<<<<<<< HEAD", MEANING.good, "left");
    this.leftText = this.sideText(CONFLICT_TOP);

    const rightTop = CONFLICT_TOP + MARKER_HEIGHT + SIDE_HEIGHT;
    this.rightFill = this.drawSide(rightTop, "=======", MEANING.rival, "right");
    this.rightText = this.sideText(rightTop);

    this.addMarker(rightTop + MARKER_HEIGHT + SIDE_HEIGHT, ">>>>>>> feature", MEANING.rival);

    this.feedbackText = this.addText(centre, FEEDBACK_Y, "", 20);

    // the third answer, which is the one a real conflict most often actually needs
    this.rewriteFill = this.add
      .rectangle(centre, REWRITE_Y, 420, 40, SURFACE.inertLit)
      .setStrokeStyle(2, MEANING.focus)
      .setInteractive({ useHandCursor: true });
    this.rewriteFill.on("pointerdown", () => this.session.choose("rewrite"));
    this.addText(centre, REWRITE_Y, "Neither. Rewrite it.", 16).setColor(hex(MEANING.focus));

    this.overlay = dimmer(this);
    this.overlayCard = panel(this, centre, this.scale.height / 2 - 10, 780, 330, MEANING.interface);
    this.overlayTitle = heading(this, centre, this.scale.height / 2 - 110, "");
    this.overlayText = this.addText(centre, this.scale.height / 2 - 58, "", 17).setOrigin(0.5, 0);
    this.countdownText = this.addText(centre, this.scale.height / 2, "", 96);

    this.startButton = button(this, centre, 458, 240, 48, "Start", MEANING.good).on(
      "pointerup",
      () => this.session.proceed(),
    );

    this.render();
  }

  update(_time: number, delta: number) {
    this.session.update(delta);
    this.render();

    if (this.session.state.phase === "finished" && !this.finished) {
      this.finished = true;
      this.onFinish(this.session.result());
    }
  }

  /**
   * The editor the conflict sits in: a window, a tab with a filename, and a gutter down the side.
   *
   * None of it is interactive. It exists so that the thing a player is reading looks like a file
   * rather than like two boxes of text, which is the whole reason this game teaches anything.
   */
  private drawEditorFrame(): void {
    const centre = this.scale.width / 2;
    const height = 452;

    panel(this, centre, EDITOR_TOP + height / 2 - 42, EDITOR_WIDTH + 20, height, SURFACE.edge);

    this.add.rectangle(centre, EDITOR_TOP - 22, EDITOR_WIDTH + 20, 26, SURFACE.inertLit);
    // the tab starts where the gutter ends, so a filename never sits on top of a line number
    const tabLeft = EDITOR_LEFT + GUTTER + 12;
    this.add
      .rectangle(tabLeft + 75, EDITOR_TOP - 22, 150, 26, SURFACE.screen)
      .setStrokeStyle(1, SURFACE.edge);
    this.add
      .text(tabLeft + 75, EDITOR_TOP - 22, "review.ts", { fontSize: "13px", color: TEXT.muted })
      .setOrigin(0.5);

    // the gutter carries nothing but is what makes the panel read as an editor rather than a box
    this.add
      .rectangle(EDITOR_LEFT + GUTTER / 2, EDITOR_TOP + height / 2 - 58, GUTTER, height - 42, SURFACE.screen)
      .setAlpha(0.55);

    for (let line = 0; line < 13; line += 1) {
      this.add
        .text(EDITOR_LEFT + GUTTER - 8, CONFLICT_TOP - 22 + line * 26, String(line + 12), {
          fontSize: "12px",
          color: TEXT.muted,
        })
        .setOrigin(1, 0.5)
        .setAlpha(0.45);
    }
  }

  /**
   * One side of the conflict: its marker line, its tinted body, and the tap target over both.
   *
   * The fill is returned because it is the only part that changes, tinting on feedback to say which
   * side the player chose and whether it was the right one.
   */
  private drawSide(
    top: number,
    marker: string,
    accent: number,
    side: ConflictSide,
  ): Phaser.GameObjects.Rectangle {
    this.addMarker(top, marker, accent);

    const fill = this.add
      .rectangle(
        this.scale.width / 2 + GUTTER / 2,
        top + MARKER_HEIGHT + SIDE_HEIGHT / 2,
        EDITOR_WIDTH - GUTTER,
        SIDE_HEIGHT,
        accent,
      )
      .setAlpha(0.12);

    // the coloured bar down the edge, which is how every diff in the world marks a changed block
    this.add.rectangle(
      EDITOR_LEFT + GUTTER + 3,
      top + MARKER_HEIGHT + SIDE_HEIGHT / 2,
      3,
      SIDE_HEIGHT,
      accent,
    );

    fill.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.session.choose(side));

    return fill;
  }

  private sideText(top: number): Phaser.GameObjects.Text {
    return this.addText(
      EDITOR_LEFT + GUTTER + 18,
      top + MARKER_HEIGHT + SIDE_HEIGHT / 2,
      "",
      17,
      EDITOR_WIDTH - GUTTER - 70,
    ).setOrigin(0, 0.5);
  }

  /**
   * A conflict marker line, in the monospace shout that a merge actually writes into your file.
   */
  private addMarker(y: number, marker: string, accent: number): void {
    this.add
      .rectangle(
        this.scale.width / 2 + GUTTER / 2,
        y + MARKER_HEIGHT / 2,
        EDITOR_WIDTH - GUTTER,
        MARKER_HEIGHT,
        accent,
      )
      .setAlpha(0.22);
    this.add
      .text(EDITOR_LEFT + GUTTER + 12, y + MARKER_HEIGHT / 2, marker, {
        fontSize: "14px",
        color: hex(accent),
      })
      .setOrigin(0, 0.5);
  }

  /**
   * Writes the current state onto the objects built in `create`, deciding nothing along the way.
   */
  private render(): void {
    const state = this.session.state;
    const { card, remainingMs, score, streak, feedback } = state.round;
    const { colours } = MERGE_CONFLICT_CONFIG;
    const playing = state.phase === "playing";

    this.hudText
      .setVisible(playing)
      .setText(`${Math.ceil(remainingMs / 1000)}s     score ${score}     streak ${streak}`);

    this.intentText.setText(card.intent);
    this.leftText.setText(card.left);
    this.rightText.setText(card.right);

    // the chosen side lights up in the answer's colour, which is feedback doing two jobs at once
    const chosen = feedback?.chosen;
    const outcome = feedback?.wasCorrect ? colours.correct : colours.incorrect;

    this.leftFill.setFillStyle(chosen === "left" ? outcome : MEANING.good);
    this.leftFill.setAlpha(chosen === "left" ? 0.34 : 0.12);
    this.rightFill.setFillStyle(chosen === "right" ? outcome : MEANING.rival);
    this.rightFill.setAlpha(chosen === "right" ? 0.34 : 0.12);
    this.rewriteFill.setFillStyle(chosen === "rewrite" ? outcome : SURFACE.inertLit);

    this.feedbackText.setText(feedback ? (feedback.wasCorrect ? "MERGED" : "STILL BROKEN") : "");
    this.feedbackText.setColor(feedback?.wasCorrect ? hex(colours.correct) : hex(colours.incorrect));

    this.renderOverlay();
  }

  private renderOverlay(): void {
    const state = this.session.state;
    const reading = state.phase === "rules";
    const counting = state.phase === "countdown";
    const over = state.phase === "finished";

    this.overlay.setVisible(!(state.phase === "playing"));
    this.overlayCard.setVisible(reading || over);
    this.overlayTitle.setVisible(reading || over);
    this.overlayText.setVisible(reading || over);
    this.countdownText.setVisible(counting);
    this.startButton.setVisible(reading);

    if (counting) {
      this.countdownText.setText(String(Math.max(1, Math.ceil(state.countdownMs / 1000))));
      return;
    }

    if (reading) {
      setCaption(this.overlayTitle, "MERGE CONFLICT!");
      this.overlayText.setText(RULES.join("\n"));
      return;
    }

    if (over) {
      const stats = this.session.result().stats ?? {};

      setCaption(this.overlayTitle, "ROUND OVER");
      this.overlayText.setText(
        [
          `${stats.correct ?? 0} of ${stats.answered ?? 0} resolved.`,
          `Best streak ${stats.bestStreak ?? 0}.`,
          "",
          "A conflict is two people changing one line,",
          "and only one of them knowing what it was for.",
        ].join("\n"),
      );
    }
  }

  private addText(x: number, y: number, content: string, size: number, wrapWidth?: number) {
    return this.add
      .text(x, y, content, {
        fontSize: `${size}px`,
        color: TEXT.ink,
        align: "center",
        lineSpacing: 7,
        wordWrap: wrapWidth ? { width: wrapWidth } : undefined,
      })
      .setOrigin(0.5);
  }
}
