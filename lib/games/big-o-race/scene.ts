/**
 * The Phaser scene for Big-O Race, drawing the track and the racers running along it.
 *
 * There is no rule in this file. Tapping a racer's lane records a prediction, and every position on
 * screen is read straight out of the progress the core reports, which is why the whole race can be
 * played back from a timeline that was computed before anybody watched it.
 *
 * That is also what leaves room for the characters this game is eventually meant to have, where the
 * quadratic racer carries a smaller one that runs a full circle around it on every step. None of
 * that is here, but the scene already knows each racer's progress at every moment, so adding it is a
 * drawing change and not a rule change.
 */

import { Scene } from "phaser";
import { BIG_O_RACE_CONFIG } from "./config.ts";
import { BigORaceSession } from "./session.ts";
import { createRng } from "../../../utils/rng.ts";
import { MEANING, SURFACE, TEXT } from "../palette.ts";
import { INK, button, dimmer, drawBackdrop, heading, hudBar, panel, setCaption } from "../chrome.ts";
import type { SceneInitData } from "../types.ts";

const HUD_Y = 28;
const PROMPT_Y = 82;
const TRACK_TOP = 150;
const TRACK_HEIGHT = 74;
// the track starts clear of the badges rather than under them, which is what was making the labels
// unreadable: they were being drawn over the lane bars and over the panel's own edge
const TRACK_LEFT = 226;
const TRACK_RIGHT = 866;
const LANE_LEFT = 206;
const LANE_RIGHT = 886;
const BADGE_X = 118;
const BADGE_WIDTH = 148;
const BADGE_HEIGHT = 36;
const MARKER = 34;
const STATUS_Y = 470;
const MAX_LANES = 4;

const RULES = [
  "Two methods do the same job on n items. They race.",
  "",
  "Click the one you think finishes first.",
  "",
  "The slower-growing method always wins.",
  "A bigger n only makes it win by further.",
];

export class GameScene extends Scene {
  private onFinish!: SceneInitData["onFinish"];
  private session!: BigORaceSession;
  private finished = false;

  private lanes: Phaser.GameObjects.Rectangle[] = [];
  private markers: Phaser.GameObjects.Rectangle[] = [];
  private badges: Phaser.GameObjects.Rectangle[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  private hudText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private overlay!: Phaser.GameObjects.Rectangle;
  private overlayCard!: Phaser.GameObjects.Container;
  private overlayTitle!: Phaser.GameObjects.Container;
  private overlayText!: Phaser.GameObjects.Text;
  private countdownText!: Phaser.GameObjects.Text;
  private startButton!: Phaser.GameObjects.Container;

  init(data: SceneInitData) {
    this.onFinish = data.onFinish;
    // the wall clock seeds the order of the races, the one place randomness is allowed in
    this.session = new BigORaceSession(BIG_O_RACE_CONFIG, createRng(Date.now()));
  }

  create() {
    const { colours } = BIG_O_RACE_CONFIG;
    const centre = this.scale.width / 2;

    drawBackdrop(this);
    hudBar(this);
    this.hudText = this.addText(centre, HUD_Y - 11, "", 15);
    this.promptText = this.addText(centre, PROMPT_Y, "", 20);

    // the track is a panel rather than four floating bars, so the race has somewhere to happen
    const trackMiddle = TRACK_TOP + (TRACK_HEIGHT * MAX_LANES) / 2;
    panel(this, (34 + LANE_RIGHT + 14) / 2, trackMiddle, LANE_RIGHT + 14 - 34, TRACK_HEIGHT * MAX_LANES + 20);

    for (let lane = 0; lane < MAX_LANES; lane += 1) {
      const y = this.laneY(lane);

      this.lanes.push(
        this.add.rectangle(
          (LANE_LEFT + LANE_RIGHT) / 2,
          y,
          LANE_RIGHT - LANE_LEFT,
          TRACK_HEIGHT - 12,
          colours.track,
        ),
      );

      // each complexity gets a box of its own, off the track, so the label is never read against a
      // moving racer or against the panel's edge
      this.badges.push(
        this.add
          .rectangle(BADGE_X, y, BADGE_WIDTH, BADGE_HEIGHT, SURFACE.screen)
          .setStrokeStyle(2, colours.racer),
      );
      this.labels.push(this.addText(BADGE_X, y, "", 17));
      this.markers.push(
        this.add.rectangle(TRACK_LEFT, y, MARKER, MARKER, colours.racer).setStrokeStyle(2, INK),
      );
    }

    // the finish line, which is the one thing a race needs and this one did not have
    this.add
      .rectangle(TRACK_RIGHT, trackMiddle, 3, TRACK_HEIGHT * MAX_LANES, MEANING.good)
      .setAlpha(0.7);

    this.statusText = this.addText(centre, STATUS_Y, "", 19);

    this.overlay = dimmer(this);
    this.overlayCard = panel(this, centre, this.scale.height / 2 - 20, 700, 300, MEANING.interface);
    this.overlayTitle = heading(this, centre, this.scale.height / 2 - 110, "");
    this.overlayText = this.addText(centre, this.scale.height / 2 - 58, "", 17).setOrigin(0.5, 0);
    this.countdownText = this.addText(centre, this.scale.height / 2, "", 96);

    this.startButton = button(this, centre, 462, 240, 48, "Start", MEANING.good).on(
      "pointerup",
      () => this.session.proceed(),
    );

    this.wirePicking();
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
   * Turns a press on a lane into a prediction, off raw pointer coordinates.
   *
   * Lanes are wide bands of screen rather than small objects, so a plain bounds check is both simpler
   * and more forgiving than object hit testing, and there is nothing else on screen to press.
   */
  private wirePicking(): void {
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      const state = this.session.state;
      if (state.phase !== "playing" || state.round.window !== "predicting") return;

      const lane = Math.floor((pointer.y - TRACK_TOP) / TRACK_HEIGHT);
      const racer = state.round.race.racers[lane];

      if (racer && pointer.y >= TRACK_TOP) this.session.predict(racer.id);
    });
  }

  private render(): void {
    const state = this.session.state;
    const round = state.round;
    const { colours } = BIG_O_RACE_CONFIG;
    const playing = state.phase === "playing";
    const predicting = round.window === "predicting";

    this.hudText
      .setVisible(playing)
      .setText(
        `Race ${round.raceIndex + 1} of ${round.totalRaces}     n = ${round.race.n}` +
          `     score ${round.score}`,
      );

    this.promptText
      .setVisible(playing)
      .setText(
        predicting
          ? `Which finishes first?     ${Math.ceil(round.windowRemainingMs / 1000)}s`
          : "Running...",
      );

    this.lanes.forEach((lane, index) => {
      const racer = round.race.racers[index];
      const shown = playing && racer !== undefined;

      lane.setVisible(shown);
      this.labels[index].setVisible(shown);
      this.badges[index].setVisible(shown);
      this.markers[index].setVisible(shown);
      if (!racer) return;

      const y = this.laneY(index);
      const progress = round.progress[racer.id] ?? 0;
      const picked = round.prediction === racer.id;
      const won = round.winner === racer.id;

      lane.setPosition((LANE_LEFT + LANE_RIGHT) / 2, y).setFillStyle(colours.track);
      lane.setAlpha(picked ? 0.55 : 0.3);

      // the badge is the thing that shows a pick, since the lane bar behind a marker is too subtle
      this.badges[index]
        .setPosition(BADGE_X, y)
        .setStrokeStyle(2, won ? colours.winner : picked ? colours.picked : colours.racer);
      this.labels[index].setPosition(BADGE_X, y).setText(racer.label);
      this.markers[index]
        .setPosition(TRACK_LEFT + (TRACK_RIGHT - TRACK_LEFT) * progress, y)
        .setFillStyle(won ? colours.winner : picked ? colours.picked : colours.racer);
    });

    this.statusText.setVisible(playing && !predicting).setText(this.outcomeLine());
    this.renderOverlay();
  }

  /**
   * What to say once a race has been decided, which is nothing at all until it has.
   */
  private outcomeLine(): string {
    const round = this.session.state.round;
    if (!round.winner) return "";

    const winner = round.race.racers.find((racer) => racer.id === round.winner);
    if (!winner) return "";

    if (round.prediction === null) return `${winner.label} wins. You did not pick.`;

    return round.prediction === round.winner
      ? `${winner.label} wins. You guessed correctly.`
      : `${winner.label} wins.${round.race.twist ? " The cheaper steps won at this size." : ""}`;
  }

  private renderOverlay(): void {
    const state = this.session.state;
    const reading = state.phase === "rules";
    const counting = state.phase === "countdown";
    const over = state.phase === "finished";

    this.overlay.setVisible(!(state.phase === "playing"));
    this.overlayTitle.setVisible(reading || over);
    this.overlayText.setVisible(reading || over);
    this.countdownText.setVisible(counting);
    this.overlayCard.setVisible(reading || over);
    this.startButton.setVisible(reading);

    if (counting) {
      this.countdownText.setText(String(Math.max(1, Math.ceil(state.countdownMs / 1000))));
      return;
    }

    if (reading) {
      setCaption(this.overlayTitle, "BIG-O RACE");
      this.overlayText.setText(RULES.join("\n"));
      return;
    }

    if (over) {
      const stats = this.session.result().stats ?? {};

      setCaption(this.overlayTitle, "ROUND OVER");
      this.overlayText.setText(
        [
          `You called ${stats.correct ?? 0} of ${stats.racesRun ?? 0} races.`,
          "",
          "Growth rate decides it once n is large.",
          "At a small n, the cost of each step decides it instead,",
          "which is why the surprising races were surprising.",
        ].join("\n"),
      );
    }
  }

  private laneY(lane: number): number {
    return TRACK_TOP + TRACK_HEIGHT / 2 + lane * TRACK_HEIGHT;
  }

  private addText(x: number, y: number, content: string, size: number) {
    return this.add
      .text(x, y, content, {
        fontSize: `${size}px`,
        color: TEXT.ink,
        align: "center",
        lineSpacing: 6,
      })
      .setOrigin(0.5);
  }
}
