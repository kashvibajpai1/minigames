/**
 * The Phaser scene for Sort Rush, which draws whichever of the four screens a visit is currently on.
 *
 * There is no rule in this file. Picking two crates chooses a pair, one of two buttons spends an
 * operation on that pair, and the session decides everything else.
 *
 * The playing screen is deliberately almost empty: the shelf, two buttons, and a bar that empties as
 * the opponent works. Round numbers, clocks and instructions all belong on the screens either side
 * of it, because during a round the only thing a player should be reading is the shelf.
 *
 * Every interaction is a tap. Dragging was tried and removed: Phaser treats any pointer movement
 * while the button is held as a drag, so clicks and drags kept being mistaken for one another.
 *
 * The player's crate values are never drawn while a round is live. The core exposes them because its
 * checks need them, but showing them would hand the player every fact for free and there would be no
 * game left. They are revealed once the round is over, which is the payoff.
 */

import { Scene } from "phaser";
import { SORT_RUSH_ROUNDS } from "./config.ts";
import type { Comparison } from "./logic.ts";
import { SortRushSession } from "./session.ts";
import { createRng } from "../../../utils/rng.ts";
import { MEANING, OVERLAY, SURFACE, TEXT } from "../palette.ts";
import { button, drawBackdrop, heading, panel, setCaption } from "../chrome.ts";
import type { SceneInitData } from "../types.ts";

const BAR_Y = 120;
const BAR_WIDTH = 620;
const BAR_HEIGHT = 20;
const SHELF_Y = 290;
const BUTTON_Y = 420;
const CRATE_WIDTH = 74;
const CRATE_HEIGHT = 86;
const SLOT_GAP = 14;
const BUTTON_WIDTH = 260;
const BUTTON_HEIGHT = 48;
const OVERLAY_TEXT_Y = 236;
// how far a card's body sits below its title, which is clear of the rule the title draws under itself
const TITLE_GAP = 52;
const RESULT_TEXT_Y = 28;
const PROCEED_Y = 462;
const FLASH_Y = 195;
const FLASH_GROWTH = 0.14;

// the result screen stacks the opponent's replay above the player's revealed shelf
const REPLAY_LABEL_Y = 122;
const REPLAY_ROW_Y = 166;
const REPLAY_CRATE_WIDTH = 50;
const REPLAY_CRATE_HEIGHT = 54;
const SHELF_LABEL_Y = 224;
const SUMMARY_Y = 360;

const MAX_CRATES = Math.max(...SORT_RUSH_ROUNDS.map((round) => round.crateCount));

/**
 * Face down crates are named by letter rather than by position number.
 *
 * A digit on a face down crate reads as its value, which is exactly the thing being hidden, so a
 * shelf showing 1 to 6 looks like a shelf that is already sorted. A letter cannot be mistaken for a
 * number between one and ninety nine.
 */
const NAMES = "ABCDEFGH".split("");

const RULES = [
  "Your crates are face down. So are the computer's.",
  "",
  "Click two crates, then either ask which is bigger",
  "or swap them. Both cost one move.",
  "",
  "Every move you make lets the computer make one too.",
  "Sort your row before it sorts its own.",
];

type Action = "compare" | "swap";

export class GameScene extends Scene {
  private onFinish!: SceneInitData["onFinish"];
  private session!: SortRushSession;
  private finished = false;

  private crates: Phaser.GameObjects.Rectangle[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private buttons: Record<Action, Phaser.GameObjects.Rectangle> = {} as never;
  private buttonLabels: Record<Action, Phaser.GameObjects.Text> = {} as never;

  private barBack!: Phaser.GameObjects.Rectangle;
  private barFill!: Phaser.GameObjects.Rectangle;
  private overlay!: Phaser.GameObjects.Rectangle;
  private overlayCard!: Phaser.GameObjects.Container;
  private overlayTitle!: Phaser.GameObjects.Container;
  private overlayText!: Phaser.GameObjects.Text;
  private countdownText!: Phaser.GameObjects.Text;
  private proceedButton!: Phaser.GameObjects.Container;
  private flashText!: Phaser.GameObjects.Text;
  private replayCrates: Phaser.GameObjects.Rectangle[] = [];
  private replayLabels: Phaser.GameObjects.Text[] = [];
  private replayLabelText!: Phaser.GameObjects.Text;
  private shelfLabelText!: Phaser.GameObjects.Text;
  private summaryText!: Phaser.GameObjects.Text;

  private first: number | null = null;
  private second: number | null = null;
  private flashRemainingMs = 0;
  private replayElapsedMs = 0;
  private replayingRound = -1;

  init(data: SceneInitData) {
    this.onFinish = data.onFinish;
    // the wall clock seeds the deal, which is the one place randomness is allowed into a game
    this.session = new SortRushSession(SORT_RUSH_ROUNDS, createRng(Date.now()));
  }

  create() {
    const centre = this.scale.width / 2;
    const { colours } = SORT_RUSH_ROUNDS[0];

    // the backdrop goes down first, because everything after it is drawn in the order it is made
    drawBackdrop(this);

    this.barBack = this.add.rectangle(centre, BAR_Y, BAR_WIDTH, BAR_HEIGHT, SURFACE.inert);
    this.barFill = this.add
      .rectangle(centre - BAR_WIDTH / 2, BAR_Y, BAR_WIDTH, BAR_HEIGHT, colours.cpu)
      .setOrigin(0, 0.5);

    for (let index = 0; index < MAX_CRATES; index += 1) {
      const crate = this.add
        .rectangle(0, SHELF_Y, CRATE_WIDTH, CRATE_HEIGHT, colours.crate)
        .setInteractive({ useHandCursor: true });

      crate.on("pointerup", () => this.onTap(index));

      this.crates.push(crate);
      this.labels.push(this.addText(0, SHELF_Y, "", 26));
    }

    this.addButton("compare", centre - BUTTON_WIDTH / 2 - 12, "Ask which is bigger");
    this.addButton("swap", centre + BUTTON_WIDTH / 2 + 12, "Swap them");

    // the waiting screens are one overlay drawn over everything rather than four separate scenes
    this.overlay = this.add
      .rectangle(centre, this.scale.height / 2, this.scale.width, this.scale.height, OVERLAY)
      .setAlpha(0.97);
    // one card behind every waiting screen, so the rules and the result sit on something
    this.overlayCard = panel(this, centre, this.scale.height / 2 - 6, 880, 470, MEANING.interface);
    for (let index = 0; index < MAX_CRATES; index += 1) {
      this.replayCrates.push(
        this.add.rectangle(0, REPLAY_ROW_Y, REPLAY_CRATE_WIDTH, REPLAY_CRATE_HEIGHT, colours.cpu),
      );
      this.replayLabels.push(this.addText(0, REPLAY_ROW_Y, "", 19));
    }

    this.replayLabelText = this.addText(centre, REPLAY_LABEL_Y, "", 16);
    this.shelfLabelText = this.addText(centre, SHELF_LABEL_Y, "", 16);
    this.summaryText = this.addText(centre, SUMMARY_Y, "", 17);
    this.flashText = this.addText(centre, FLASH_Y, "", 46);
    this.overlayTitle = heading(this, centre, OVERLAY_TEXT_Y - 96, "");
    this.overlayText = this.addText(centre, OVERLAY_TEXT_Y, "", 17).setOrigin(0.5, 0);
    // the countdown gets a text object of its own rather than resizing a shared one. changing a
    // font size re-renders the whole string to a texture, and doing that every frame made the
    // count stutter, worst on the first digit where it rebuilt from the full rules block
    this.countdownText = this.addText(centre, this.scale.height / 2, "", 96);

    this.proceedButton = button(
      this,
      centre,
      PROCEED_Y,
      BUTTON_WIDTH,
      BUTTON_HEIGHT,
      "Start",
      MEANING.good,
    ).on("pointerup", () => this.session.proceed());

    this.render();
  }

  update(_time: number, delta: number) {
    this.session.update(delta);
    this.flashRemainingMs = Math.max(0, this.flashRemainingMs - delta);
    this.advanceReplay(delta);
    this.render();

    if (this.session.state.phase === "finished" && !this.finished) {
      this.finished = true;
      this.onFinish(this.session.result());
    }
  }

  private addButton(action: Action, x: number, caption: string): void {
    const { colours } = SORT_RUSH_ROUNDS[0];

    this.buttons[action] = this.add
      .rectangle(x, BUTTON_Y, BUTTON_WIDTH, BUTTON_HEIGHT, colours.slot)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", () => this.spendOn(action));

    this.buttonLabels[action] = this.addText(x, BUTTON_Y, caption, 18);
  }

  /**
   * Adds a crate to the chosen pair, or takes it back out if it was already chosen.
   */
  private onTap(index: number): void {
    if (this.session.state.phase !== "playing") return;

    if (this.first === index) {
      this.first = this.second;
      this.second = null;
      return;
    }

    if (this.second === index) {
      this.second = null;
      return;
    }

    if (this.first === null) {
      this.first = index;
      return;
    }

    if (this.second === null) {
      this.second = index;
      return;
    }

    // a third pick pushes the oldest out, so changing your mind never needs a reset button
    this.first = this.second;
    this.second = index;
  }

  /**
   * Spends one operation on the chosen pair, then clears it so the next choice starts clean.
   */
  private spendOn(action: Action): void {
    const { first, second } = this;
    if (first === null || second === null) return;

    const before = this.session.state.round.operations;

    if (action === "compare") {
      this.session.compare(first, second);
      // only shout an answer that was actually given, since the core may have refused the operation
      if (this.session.state.round.operations > before) {
        this.flashRemainingMs = SORT_RUSH_ROUNDS[this.session.state.roundIndex].flashMs;
      }
    } else {
      this.session.swap(first, second);
      // the answer reverses when its own pair moves, so the shout no longer matches what it said
      this.flashRemainingMs = 0;
    }

    this.first = null;
    this.second = null;
    this.render();
  }

  /**
   * Writes the session's state onto the objects built in `create`, deciding nothing along the way.
   */
  private render(): void {
    const state = this.session.state;
    const round = state.round;
    const { colours } = SORT_RUSH_ROUNDS[state.roundIndex];
    const playing = state.phase === "playing";
    const revealed = state.phase === "roundOver" || state.phase === "finished";

    const remaining =
      round.cpuTotalSteps === 0 ? 0 : 1 - round.cpuStepIndex / round.cpuTotalSteps;
    this.barFill.width = BAR_WIDTH * Math.max(0, remaining);
    this.barBack.setVisible(playing);
    this.barFill.setVisible(playing);

    this.crates.forEach((crate, index) => {
      const inRound = index < round.crateCount;
      const shown = inRound && (playing || revealed);

      crate.setVisible(shown);
      this.labels[index].setVisible(shown);
      if (!shown) return;

      crate.setPosition(this.slotX(index, round.crateCount), SHELF_Y);
      crate.setScale(this.crateScale(index, round.lastComparison));
      // on the reveal every crate goes plain, so the numbers are the only thing left to read
      crate.setFillStyle(
        revealed ? colours.crate : this.crateColour(index, round.lastComparison, colours),
      );

      // face down while the round runs, so a crate is known by its position, revealed once it ends
      this.labels[index].setText(revealed ? String(round.crates[index] ?? "") : NAMES[index]);
      this.labels[index].setPosition(crate.x, SHELF_Y);
    });

    const ready = playing && this.first !== null && this.second !== null;
    for (const action of ["compare", "swap"] as const) {
      this.buttons[action].setVisible(playing);
      this.buttonLabels[action].setVisible(playing);
      this.buttons[action].setFillStyle(ready ? colours.action : colours.slot);
      this.buttons[action].setAlpha(ready ? 1 : 0.45);
      this.buttonLabels[action].setAlpha(ready ? 1 : 0.45);
    }

    this.renderFlash(round.lastComparison, playing);
    this.renderReplay();
    this.renderOverlay();
  }

  /**
   * Runs the opponent's whole algorithm past the player once the round is over, on a loop.
   *
   * Being told that quicksort took twenty three operations means very little. Watching those twenty
   * three go by, and seeing that bubble sort spent most of its own re-checking pairs it had already
   * settled, is the only part of this game that explains why one algorithm is better than another.
   */
  private advanceReplay(deltaMs: number): void {
    const state = this.session.state;

    if (state.phase !== "roundOver") {
      this.replayingRound = -1;
      return;
    }

    if (this.replayingRound !== state.roundIndex) {
      this.replayingRound = state.roundIndex;
      this.replayElapsedMs = 0;
      return;
    }

    const { replayMsPerStep, replayHoldMs } = SORT_RUSH_ROUNDS[state.roundIndex];
    const runMs = state.round.cpuTotalSteps * replayMsPerStep;

    this.replayElapsedMs += deltaMs;
    if (this.replayElapsedMs > runMs + replayHoldMs) this.replayElapsedMs = 0;
  }

  private renderReplay(): void {
    const state = this.session.state;
    const showing = state.phase === "roundOver";
    const { colours, replayMsPerStep } = SORT_RUSH_ROUNDS[state.roundIndex];

    this.replayLabelText.setVisible(showing);
    this.shelfLabelText.setVisible(showing);
    this.summaryText.setVisible(showing);

    if (!showing) {
      this.replayCrates.forEach((crate) => crate.setVisible(false));
      this.replayLabels.forEach((label) => label.setVisible(false));
      return;
    }

    const round = state.round;
    const at = Math.min(
      Math.floor(this.replayElapsedMs / replayMsPerStep),
      round.cpuTotalSteps,
    );
    const { crates, step } = this.session.opponentAt(at);
    const touched = step
      ? step.kind === "write"
        ? [step.index]
        : [step.a, step.b]
      : [];

    this.replayLabelText.setText(
      `How ${state.algorithm} sort did it: step ${at} of ${round.cpuTotalSteps}`,
    );

    this.summaryText.setText(
      `You used ${round.operations} moves: ${round.comparisons} asking, ${round.playerSwaps} swapping.`,
    );

    this.replayCrates.forEach((crate, index) => {
      const inRound = index < round.crateCount;

      crate.setVisible(inRound);
      this.replayLabels[index].setVisible(inRound);
      if (!inRound) return;

      const x = this.rowX(index, round.crateCount, REPLAY_CRATE_WIDTH);
      crate.setPosition(x, REPLAY_ROW_Y);
      crate.setFillStyle(touched.includes(index) ? colours.target : colours.cpu);
      this.replayLabels[index].setText(String(crates[index] ?? "")).setPosition(x, REPLAY_ROW_Y);
    });
  }

  /**
   * Shouts the answer for a moment, so a comparison lands as an event rather than a colour change.
   *
   * It names the two crates by letter rather than showing what is on them. Seeing the values would
   * be strictly more powerful than comparing, and a player who could read the shelf would beat every
   * sorting algorithm in about two operations per crate, which would leave no race to run.
   */
  private renderFlash(answer: Comparison | null, playing: boolean): void {
    const showing = playing && answer !== null && this.flashRemainingMs > 0;

    this.flashText.setVisible(showing);
    if (!showing || !answer) return;

    const [bigger, smaller] = answer.aIsLarger ? [answer.a, answer.b] : [answer.b, answer.a];
    this.flashText.setText(`${NAMES[bigger]}  >  ${NAMES[smaller]}`);
  }

  /**
   * Swells the two crates an answer was about, easing back to normal as the shout fades.
   */
  private crateScale(index: number, answer: Comparison | null): number {
    if (!answer || this.flashRemainingMs === 0) return 1;
    if (index !== answer.a && index !== answer.b) return 1;

    const flashMs = SORT_RUSH_ROUNDS[this.session.state.roundIndex].flashMs;

    return 1 + FLASH_GROWTH * (this.flashRemainingMs / flashMs);
  }

  /**
   * Draws whichever waiting screen applies, and hides the lot while a round is being played.
   */
  private renderOverlay(): void {
    const state = this.session.state;
    const waiting = state.phase === "rules" || state.phase === "roundOver";
    const counting = state.phase === "countdown";
    const showText = waiting || counting || state.phase === "finished";

    // the result screen leaves the shelf uncovered on purpose, because seeing what the crates
    // actually were is the payoff for having sorted them blind
    const covers = counting || state.phase === "rules" || state.phase === "finished";

    this.overlay.setVisible(covers);
    this.overlayCard.setVisible(covers);
    this.overlayText.setVisible(showText && !counting);
    this.overlayTitle.setVisible(showText && !counting);
    setCaption(this.overlayTitle, this.cardTitle());
    this.countdownText.setVisible(counting);
    this.proceedButton.setVisible(waiting);

    // the title and its body move together, one gap apart, so the rule never lands on the text
    const titleY = state.phase === "roundOver" ? RESULT_TEXT_Y : OVERLAY_TEXT_Y - 96;

    this.overlayTitle.setPosition(this.scale.width / 2, titleY);
    this.overlayText.setPosition(this.scale.width / 2, titleY + TITLE_GAP);
    this.proceedButton.setPosition(
      this.scale.width / 2,
      state.phase === "roundOver" ? BUTTON_Y : PROCEED_Y,
    );

    if (!showText) return;

    if (counting) {
      // the crates stay hidden behind the overlay, so the countdown is the only thing on screen
      this.countdownText.setText(String(Math.max(1, Math.ceil(state.countdownMs / 1000))));
      return;
    }

    this.overlayText.setText(this.overlayLines().join("\n"));

    if (waiting) {
      setCaption(this.proceedButton, state.phase === "rules" ? "Start" : this.nextCaption());
    }
  }

  private overlayLines(): string[] {
    const state = this.session.state;

    if (state.phase === "rules") return RULES;

    if (state.phase === "finished") {
      return [
        `You won ${state.roundsWon} of ${state.totalRounds} rounds.`,
        "",
        "Bubble sort keeps re-checking pairs it has already sorted,",
        "so you beat it. Quicksort barely moves anything, so it beat you.",
        "",
        "Every move cost you both the same.",
        "Only the method was different.",
      ];
    }

    const outcome = state.round.phase === "won" ? "You sorted it first." : "The computer won.";

    return [`Round ${state.roundIndex + 1} of ${state.totalRounds}. ${outcome}`];
  }

  /**
   * What the card at the top of a waiting screen calls itself.
   */
  private cardTitle(): string {
    const phase = this.session.state.phase;

    if (phase === "rules") return "SORT RUSH";

    return phase === "finished" ? "THAT IS THE POINT" : "ROUND OVER";
  }

  private nextCaption(): string {
    return this.session.state.isLastRound ? "See the result" : "Next round";
  }

  /**
   * Which colour a crate wears, which is how the answer to a comparison is actually delivered.
   *
   * The last answer stays painted on the two crates it was about until another question is asked,
   * rather than being announced once and lost. A sentence that appears for a moment is no use when
   * the thing it describes is a face down box among other identical face down boxes.
   */
  private crateColour(
    index: number,
    answer: Comparison | null,
    colours: (typeof SORT_RUSH_ROUNDS)[number]["colours"],
  ): number {
    if (index === this.first || index === this.second) return colours.target;
    if (!answer) return colours.crate;

    const larger = answer.aIsLarger ? answer.a : answer.b;
    const smaller = answer.aIsLarger ? answer.b : answer.a;

    if (index === larger) return colours.bigger;
    if (index === smaller) return colours.smaller;

    return colours.crate;
  }

  private slotX(index: number, count: number): number {
    return this.rowX(index, count, CRATE_WIDTH);
  }

  private rowX(index: number, count: number, width: number): number {
    const pitch = width + SLOT_GAP;

    return this.scale.width / 2 - ((count - 1) * pitch) / 2 + index * pitch;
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
