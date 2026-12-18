/**
 * The Phaser scene for Cache Money, drawing the program's request stream, the cache and the disk.
 *
 * There is no rule in this file. Dragging the belt's head block onto a cache slot, or tapping a slot,
 * both ask the session to take that block; everything drawn is read back out of the session.
 *
 * Two pieces of arithmetic belong to the scene rather than the core. A request's screen position is
 * worked out from how long it has left to fall, and a request steers toward whichever block is going to
 * serve it, so a request visibly travels to the line that answers it instead of dropping in a column
 * and being served by something on the other side of the row. Neither is a rule: the core decides
 * what a request does when it arrives, and this decides where the player watches it happen.
 */

import { Scene } from "phaser";
import { CACHE_MONEY_CONFIG, type BlockTag } from "./config.ts";
import type { BeltSlot, Request, Block } from "./logic.ts";
import { CacheMoneySession } from "./session.ts";
import { createRng } from "../../../utils/rng.ts";
import { MEANING, OVERLAY, SURFACE, TEXT } from "../palette.ts";
import { button, drawBackdrop, heading, hudBar, panel, setCaption } from "../chrome.ts";
import type { SceneInitData } from "../types.ts";

// vertical bands, spaced so nothing overlaps: workload 48 to 228, cache 360 to 436, belt 470 to 518
const STREAM_TOP = 48;
// the workload is six wide and ten tall, so its height is what constrains it. wide flat cells make
// the stream reads across the screen rather than as a thin column down the middle
const CELL_WIDTH = 46;
const CELL_HEIGHT = 14;
const CELL_GAP_X = 4;
const CELL_GAP_Y = 4;
const FALL_TOP = 236;
const FALL_BOTTOM = 352;
const CACHE_Y = 398;
const CACHE_WIDTH = 108;
const CACHE_HEIGHT = 76;
const CACHE_GAP = 20;
const BELT_LABEL_Y = 452;
const BELT_Y = 494;
const BELT_WIDTH = 76;
const BELT_HEIGHT = 48;
const BELT_GAP = 16;
// the strip starts here and runs off the right edge, so it reads as a belt crossing the screen
// rather than as a short row that resets. the head never slides further left than BELT_LEFT minus
// one pitch, so the block the player can take is always somewhere they can reach it.
// where the block that has just gone past sits, with the rest of the belt running off both edges
const BELT_LEFT = 150;
const GRAB_PAD = 8;
const REQUEST_SIZE = 14;
// how long a missed request takes to carry on down to the disk, which is what a miss costs you
const MISS_TRAVEL_MS = 620;
const HIT_FLASH_MS = 260;

const RULES = [
  "The program asks for one block of data at a time.",
  "",
  "You have three cache lines. A request is only served if",
  "one of your lines already holds that block.",
  "",
  "Drag blocks off the belt into your lines before they are asked for.",
  "",
  `${CACHE_MONEY_CONFIG.missLimit} misses and the program stalls.`,
];

export class GameScene extends Scene {
  private onFinish!: SceneInitData["onFinish"];
  private session!: CacheMoneySession;
  private finished = false;

  private cells: Phaser.GameObjects.Rectangle[] = [];
  private requests = new Map<number, Phaser.GameObjects.Rectangle>();
  private slots: Phaser.GameObjects.Rectangle[] = [];
  private slotLabels: Phaser.GameObjects.Text[] = [];
  private beltBlocks: Phaser.GameObjects.Rectangle[] = [];
  private carried!: Phaser.GameObjects.Rectangle;

  private hudText!: Phaser.GameObjects.Text;
  private beltLabel!: Phaser.GameObjects.Text;
  private overlay!: Phaser.GameObjects.Rectangle;
  private overlayCard!: Phaser.GameObjects.Container;
  private overlayTitle!: Phaser.GameObjects.Container;
  private overlayText!: Phaser.GameObjects.Text;
  private countdownText!: Phaser.GameObjects.Text;
  private startButton!: Phaser.GameObjects.Container;

  private carriedIndex: number | null = null;
  private answered: { rect: Phaser.GameObjects.Rectangle; served: boolean; ageMs: number }[] = [];

  init(data: SceneInitData) {
    this.onFinish = data.onFinish;
    // the wall clock seeds the workload and the belt, the one place randomness is allowed in
    this.session = new CacheMoneySession(CACHE_MONEY_CONFIG, createRng(Date.now()));
  }

  create() {
    const { colours, cacheSlots, diskLookahead } = CACHE_MONEY_CONFIG;
    const centre = this.scale.width / 2;

    // the backdrop goes down first, because everything after it is drawn in the order it is made
    drawBackdrop(this);
    hudBar(this);
    this.hudText = this.addText(centre, 17, "", 15);

    for (let slot = 0; slot < cacheSlots; slot += 1) {
      const x = this.rowX(slot, cacheSlots, CACHE_WIDTH, CACHE_GAP);

      this.slots.push(this.add.rectangle(x, CACHE_Y, CACHE_WIDTH, CACHE_HEIGHT, colours.slot));
      this.slotLabels.push(this.addText(x, CACHE_Y, "", 16));
    }

    this.beltLabel = this.addText(centre, BELT_LABEL_Y, "", 15);

    // one object per visible block, which is the stretch either side of the head
    for (let block = 0; block < CACHE_MONEY_CONFIG.diskTrailing + 1 + diskLookahead; block += 1) {
      this.beltBlocks.push(this.add.rectangle(0, BELT_Y, BELT_WIDTH, BELT_HEIGHT, colours.disk));
    }

    // the head is carried rather than the strip, so it is its own object and always on top
    // no setInteractive: the carry works off raw pointer coordinates, not Phaser's hit testing
    this.carried = this.add.rectangle(BELT_LEFT, BELT_Y, BELT_WIDTH, BELT_HEIGHT, colours.disk);

    this.wireCarrying();

    this.overlay = this.add
      .rectangle(centre, this.scale.height / 2, this.scale.width, this.scale.height, OVERLAY)
      .setAlpha(0.97);
    // one card behind every waiting screen, so the rules and the result sit on something
    this.overlayCard = panel(this, centre, this.scale.height / 2 - 10, 820, 400, MEANING.interface);
    this.overlayTitle = heading(this, centre, 168, "");
    this.overlayText = this.addText(centre, 220, "", 17).setOrigin(0.5, 0);
    this.countdownText = this.addText(centre, this.scale.height / 2, "", 96);

    this.startButton = button(this, centre, 470, 240, 48, "Start", MEANING.good).on(
      "pointerup",
      () => this.session.proceed(),
    );

    this.render();
  }

  update(_time: number, delta: number) {
    /*
      `resolved` is a record of what the last core update decided, and the core only empties it when
      it runs again. The session stops running it the moment the round ends, so from that frame on the
      list holds the final answer for ever. Collecting it every frame regardless minted a fresh
      rectangle per frame, which is why missing the last request drew a solid column down the screen.

      Whether the core was live is therefore read before it is advanced, not after. On the frame that
      ends the round it is still true, so the last request is still collected and still animates; on
      every frame after it is false and nothing is collected again.
    */
    const wasLive = this.session.state.phase === "playing";

    this.session.update(delta);
    if (wasLive) this.collectAnswers();
    this.ageAnswers(delta);
    this.render();

    if (this.session.state.phase === "finished" && !this.finished) {
      this.finished = true;
      this.onFinish(this.session.result());
    }
  }

  /**
   * Carries the head block with the pointer, using plain pointer events rather than Phaser's dragging.
   *
   * Phaser's drag machinery has cost this project two rounds of debugging already: it begins a drag
   * on any movement at all, needs a distance threshold to tell a click from a carry, and raises a
   * pointer release on whatever is underneath at the end, which quietly fired a second take and put
   * the wrong block in the slot. Press, move, release is three events and no state machine, and it
   * does exactly what it says.
   */
  /**
   * Carries a block off the belt with the pointer, using plain pointer events rather than hit testing.
   *
   * The block is remembered by its place on the whole belt, not by which object drew it, so the belt
   * can roll on underneath the player's hand and they are still holding the block they picked up.
   * Letting go anywhere but a cache slot changes nothing: the block was never off the belt, so it
   * simply returns to wherever the belt has carried it to, off screen if that is where it has got to.
   */
  private wireCarrying(): void {
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.session.state.phase !== "playing") return;

      const grabbed = this.beltSlotUnder(pointer.x, pointer.y);
      if (grabbed === null) return;

      this.carriedIndex = grabbed;
      this.carried.setPosition(pointer.x, pointer.y);
      this.children.bringToTop(this.carried);
    });

    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (this.carriedIndex !== null) this.carried.setPosition(pointer.x, pointer.y);
    });

    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      const carried = this.carriedIndex;
      if (carried === null) return;

      const slot = this.slotUnder(pointer.x, pointer.y);
      if (slot !== null) this.session.loadIntoCache(slot, carried);

      this.carriedIndex = null;
      this.render();
    });
  }

  /**
   * Finds which belt position a press landed on, or nothing when it missed the belt.
   *
   * Every block on screen can be taken, so this searches the whole visible stretch rather than one
   * privileged spot, and returns the position on the belt rather than the position in the row.
   */
  private beltSlotUnder(x: number, y: number): number | null {
    if (Math.abs(y - BELT_Y) > BELT_HEIGHT / 2 + GRAB_PAD) return null;

    const { diskRow, beltProgress } = this.session.state.round;
    const pitch = BELT_WIDTH + BELT_GAP;

    for (const slot of diskRow) {
      if (!slot.block) continue;

      const at = this.beltX(slot.index, beltProgress, pitch);
      if (Math.abs(x - at) <= BELT_WIDTH / 2 + GRAB_PAD) return slot.index;
    }

    return null;
  }

  /**
   * Where a belt position is drawn right now, given how far the belt has rolled.
   */
  private beltX(index: number, progress: number, pitch: number): number {
    const { diskRow } = this.session.state.round;
    const fromFirst = index - diskRow[0].index - CACHE_MONEY_CONFIG.diskTrailing;

    return BELT_LEFT + fromFirst * pitch - progress * pitch;
  }

  /**
   * Finds the cache slot a dropped block is over, or nothing when it was dropped elsewhere.
   */
  private slotUnder(x: number, y: number): number | null {
    if (Math.abs(y - CACHE_Y) > CACHE_HEIGHT) return null;

    const { cacheSlots } = CACHE_MONEY_CONFIG;
    const pitch = CACHE_WIDTH + CACHE_GAP;
    const slot = Math.round((x - this.rowX(0, cacheSlots, CACHE_WIDTH, CACHE_GAP)) / pitch);

    return slot >= 0 && slot < cacheSlots ? slot : null;
  }

  private render(): void {
    const state = this.session.state;
    const round = state.round;
    const { colours, missLimit } = CACHE_MONEY_CONFIG;
    const playing = state.phase === "playing";

    this.hudText
      .setVisible(playing)
      .setText(
        `${Math.ceil(round.remainingMs / 1000)}s     caught ${round.hits}` +
          `     missed ${round.misses} of ${missLimit}     left ${round.requestsRemaining}`,
      );
    this.beltLabel
      .setVisible(playing)
      .setText("Drag any block off the disk into a cache line. Loading it evicts what was there.");

    this.renderWorkload(round.workload, colours.blocks, playing);
    this.renderRequests(round.requests, round.cache, colours.blocks, playing);

    round.cache.forEach((block, slot) => {
      this.slots[slot].setVisible(playing);
      this.slotLabels[slot].setVisible(playing);
      this.slots[slot].setFillStyle(block ? colours.blocks[block.colour] : colours.slot);
      this.slots[slot].setAlpha(block && block.remaining === 0 ? 0.3 : 1);
      this.slotLabels[slot].setText(block ? `${block.remaining} left` : "empty");
    });

    this.renderBelt(round.diskRow, round.beltProgress, colours, playing);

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
      setCaption(this.overlayTitle, "CACHE MONEY");
      this.overlayText.setText(RULES.join("\n"));
      return;
    }

    if (over) {
      const round = state.round;
      setCaption(this.overlayTitle, round.phase === "won" ? "PROGRAM COMPLETE" : "STALLED");
      const resolved = round.hits + round.misses;
      const rate = resolved === 0 ? 0 : Math.round((round.hits / resolved) * 100);

      this.overlayText.setText(
        [
          round.phase === "won"
            ? "The program ran to completion."
            : "Too many misses. The program stalled.",
          "",
          `You served ${round.hits} requests from cache and missed ${round.misses}.`,
          `That is a ${rate} percent hit rate.`,
          "",
          round.requestsRemaining > 0
            ? `${round.requestsRemaining} requests never got served.`
            : "Every request was served.",
        ].join("\n"),
      );
    }
  }

  /**
   * Draws the belt as a strip rolling steadily leftward rather than as blocks that jump every so often.
   *
   * Each block is offset by how far the belt has rolled toward its next advance, so the row slides
   * continuously and the extra block at the end feeds in from the right. The head is drawn as its own
   * object so that carrying it does not disturb the strip, and so that it keeps the colour of the
   * block that was actually picked up while the belt rolls on underneath.
   */
  private renderBelt(
    slots: readonly BeltSlot[],
    progress: number,
    colours: (typeof CACHE_MONEY_CONFIG)["colours"],
    playing: boolean,
  ): void {
    const pitch = BELT_WIDTH + BELT_GAP;

    slots.forEach((slot, position) => {
      const belt = this.beltBlocks[position];
      if (!belt) return;

      // an empty position is one whose block has been taken, and the gap rolls away like anything else
      const carried = slot.index === this.carriedIndex;
      belt.setVisible(playing && slot.block !== null && !carried);
      if (!slot.block) return;

      belt.setPosition(this.beltX(slot.index, progress, pitch), BELT_Y);
      belt.setFillStyle(colours.blocks[slot.block.colour]);
    });

    const held = slots.find((slot) => slot.index === this.carriedIndex);
    this.carried.setVisible(playing && held?.block != null);
    if (!held?.block) return;

    this.carried.setFillStyle(colours.blocks[held.block.colour]);
  }

  private renderWorkload(
    workload: readonly (readonly BlockTag[])[],
    palette: Readonly<Record<BlockTag, number>>,
    visible: boolean,
  ): void {
    let index = 0;

    workload.forEach((row, rowIndex) => {
      row.forEach((colour, cellIndex) => {
        const cell = this.cellAt(index++);

        cell.setVisible(visible);
        cell.setPosition(this.workloadX(cellIndex), STREAM_TOP + rowIndex * (CELL_HEIGHT + CELL_GAP_Y));
        cell.setFillStyle(palette[colour]);
      });
    });

    for (let spare = index; spare < this.cells.length; spare += 1) {
      this.cells[spare].setVisible(false);
    }
  }

  /**
   * Draws each falling request, steering it toward the block that is going to catch it.
   *
   * A request leaves the column it drained from and arrives over its matching slot, so the sand
   * visibly cascades into the right block. With no matching block it falls straight down, which is the
   * honest picture of a request that has nowhere to go.
   */
  /**
   * Turns each request the core just answered into something the player can watch happen.
   *
   * A served request pops where the line answered it and is gone. A missed one carries on down past
   * the cache to the disk, because that is exactly what a miss costs: the block was not held, so it
   * has to be fetched. Letting a missed request simply vanish threw that away, and left it looking
   * as though it had drifted into the wrong line.
   */
  private collectAnswers(): void {
    const { colours } = CACHE_MONEY_CONFIG;

    for (const answer of this.session.state.round.resolved) {
      const rect = this.add.rectangle(
        this.workloadX(answer.column),
        FALL_BOTTOM,
        REQUEST_SIZE,
        REQUEST_SIZE,
        answer.served ? colours.hit : colours.blocks[answer.colour],
      );

      this.answered.push({ rect, served: answer.served, ageMs: 0 });
    }
  }

  /**
   * Carries the answered requests through their moment and then throws them away.
   */
  private ageAnswers(deltaMs: number): void {
    const survivors: typeof this.answered = [];

    for (const answer of this.answered) {
      const ageMs = answer.ageMs + deltaMs;
      const life = answer.served ? HIT_FLASH_MS : MISS_TRAVEL_MS;
      const through = ageMs / life;

      if (through >= 1) {
        answer.rect.destroy();
        continue;
      }

      if (answer.served) {
        answer.rect.setScale(1 + through * 0.8).setAlpha(1 - through);
      } else {
        // straight on down to the disk, dimming as it goes, because that is where it has to go now
        answer.rect.setPosition(answer.rect.x, FALL_BOTTOM + (BELT_Y - FALL_BOTTOM) * through);
        answer.rect.setAlpha(0.85 - through * 0.7);
      }

      survivors.push({ ...answer, ageMs });
    }

    this.answered = survivors;
  }

  private renderRequests(
    requests: readonly Request[],
    cache: readonly (Block | null)[],
    palette: Readonly<Record<BlockTag, number>>,
    visible: boolean,
  ): void {
    const alive = new Set(requests.map((request) => request.id));

    for (const [id, rectangle] of this.requests) {
      if (!alive.has(id)) {
        rectangle.destroy();
        this.requests.delete(id);
      }
    }

    for (const request of requests) {
      let rectangle = this.requests.get(request.id);

      if (!rectangle) {
        rectangle = this.add.rectangle(0, 0, REQUEST_SIZE, REQUEST_SIZE, palette[request.colour]);
        this.requests.set(request.id, rectangle);
      }

      rectangle.setVisible(visible);

      const fallen = 1 - request.arrivingInMs / CACHE_MONEY_CONFIG.requestTravelMs;
      const from = this.workloadX(request.column);
      const slot = cache.findIndex(
        (block) => block !== null && block.colour === request.colour && block.remaining > 0,
      );
      const to =
        slot === -1
          ? from
          : this.rowX(slot, CACHE_MONEY_CONFIG.cacheSlots, CACHE_WIDTH, CACHE_GAP);

      rectangle.setPosition(
        from + (to - from) * fallen,
        FALL_TOP + (FALL_BOTTOM - FALL_TOP) * fallen,
      );
    }
  }

  private cellAt(index: number): Phaser.GameObjects.Rectangle {
    let cell = this.cells[index];

    if (!cell) {
      cell = this.add.rectangle(0, 0, CELL_WIDTH, CELL_HEIGHT, SURFACE.inert);
      this.cells[index] = cell;
    }

    return cell;
  }

  private workloadX(column: number): number {
    return this.rowX(column, CACHE_MONEY_CONFIG.streamWidth, CELL_WIDTH, CELL_GAP_X);
  }

  private rowX(index: number, count: number, width: number, gap: number): number {
    const pitch = width + gap;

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
