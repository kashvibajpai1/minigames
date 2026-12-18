/**
 * Every rule of a Cache Money round, with no idea that a screen exists.
 *
 * A program issues one request at a time for a block of data. The player holds a few cache lines, and
 * a request is served if a line already holds a block with its tag and that block is still fresh.
 * Anything else is a miss. Blocks roll past on the disk, and loading one into a line is the only way
 * the cache ever changes.
 *
 * This file imports nothing from Phaser, reads no clock, touches no DOM, and generates no unseeded
 * randomness, so a whole round can be played out by a plain assert.
 */

import type { Rng } from "../../../utils/rng.ts";
import { markOutOfPerfect } from "../score.ts";
import { COLOUR_IDS, type CacheMoneyConfig, type BlockTag } from "./config.ts";
import type { GameResult } from "../types.ts";

export type CacheMoneyPhase = "playing" | "won" | "lost";

/**
 * A block of data, which serves requests for its own tag until it goes stale and has to be refetched.
 */
export type Block = {
  readonly colour: BlockTag;
  readonly remaining: number;
};

/**
 * A request in flight, described by how long it has left rather than by where it is.
 *
 * The column it drained from is carried along because it is a fact about the workload rather than
 * about the screen: this request came from that part of the program's stream. Everything else about
 * where it appears is the scene's business.
 */
export type Request = {
  readonly id: number;
  readonly colour: BlockTag;
  readonly column: number;
  readonly arrivingInMs: number;
};

/**
 * One position on the belt, which may be empty because its block has been taken.
 *
 * The index is the block's place on the whole belt rather than its place in the visible window, so a
 * player carrying a block can still be talking about the same one after the belt has rolled on.
 */
export type BeltSlot = {
  readonly block: Block | null;
  readonly index: number;
};

/**
 * A request that has just been answered, and how.
 *
 * The core reports this because whether a request was served is a fact about the round, not a
 * drawing decision, and the scene must not work it out again from a cache that has since changed.
 * A miss is worth showing properly: it means the block had to be fetched from disk, which is the
 * entire cost the game is about.
 */
export type Resolved = {
  readonly id: number;
  readonly colour: BlockTag;
  readonly column: number;
  readonly served: boolean;
};

export type CacheMoneyState = {
  readonly workload: readonly (readonly BlockTag[])[];
  readonly requests: readonly Request[];
  readonly resolved: readonly Resolved[];
  readonly cache: readonly (Block | null)[];
  readonly diskRow: readonly BeltSlot[];
  readonly beltProgress: number;
  readonly hits: number;
  readonly misses: number;
  readonly missLimit: number;
  readonly requestsRemaining: number;
  readonly remainingMs: number;
  readonly phase: CacheMoneyPhase;
};

/**
 * Runs one round of Cache Money, won by serving the whole workload and lost by missing too often.
 */
export class CacheMoneyCore {
  private readonly config: CacheMoneyConfig;

  private workload: BlockTag[][];
  private requests: Request[] = [];
  private resolved: Resolved[] = [];
  private cache: (Block | null)[];
  private belt: (Block | null)[];
  private diskHead = 0;

  private elapsedMs = 0;
  private sinceDrainMs = 0;
  private sinceDiskMs = 0;
  private nextRequestId = 1;
  private hits = 0;
  private misses = 0;
  private phase: CacheMoneyPhase = "playing";

  /**
   * Serving every request the workload ever held, which is what a thousand means at this machine.
   *
   * It is read once at construction rather than derived at the end, because the workload drains as the
   * round runs and by the time a result is wanted there is nothing left to count.
   */
  private readonly perfectRun: number;

  constructor(config: CacheMoneyConfig, rng: Rng) {
    this.config = config;
    this.workload = buildWorkload(config, rng);
    this.cache = new Array(config.cacheSlots).fill(null);
    this.belt = buildBelt(config, this.workload, rng);
    this.perfectRun = this.requestsRemaining;
  }

  get state(): CacheMoneyState {
    return {
      workload: this.workload,
      requests: this.requests,
      resolved: this.resolved,
      cache: this.cache,
      diskRow: this.visibleDisk,
      beltProgress: this.sinceDiskMs / this.config.diskAdvanceMs,
      hits: this.hits,
      misses: this.misses,
      missLimit: this.config.missLimit,
      requestsRemaining: this.requestsRemaining,
      remainingMs: Math.max(0, this.config.roundMs - this.elapsedMs),
      phase: this.phase,
    };
  }

  /**
   * Advances the round, in an order that is itself a rule rather than an accident.
   *
   * The clock moves, then the belt, then the requests already falling age and land, then the workload
   * drains fresh ones, and only then are the endings judged.
   *
   * Two orderings in there are rules rather than accidents. Resolving requests after the belt has
   * moved is what lets a block taken on the same frame a request lands still catch it, which is the
   * forgiving reading and the one a player expects, since acting at the last moment is exactly what
   * the game is asking for. Draining after resolving is what stops a request born this frame being
   * aged by the whole of this frame and landing the instant it appears.
   */
  update(deltaMs: number): void {
    if (this.phase !== "playing") return;

    this.elapsedMs += deltaMs;
    this.resolved = [];
    this.advanceDisk(deltaMs);
    this.landRequests(deltaMs);
    this.issueRequests(deltaMs);
    this.judge();
  }

  /**
   * Lifts a block off the belt into a cache slot, discarding whatever was in that slot.
   *
   * Any block the player can see may be taken, named by its place on the belt rather than its place in
   * the visible window, so that a block being carried is still the same block after the belt has rolled.
   * Taking one leaves a gap where it was, which rolls away like everything else.
   *
   * The pressure in this game is the belt moving on regardless: a block that has gone past cannot be
   * fetched back, and the workload keeps draining while the player makes up their mind.
   */
  loadIntoCache(slotIndex: number, beltIndex: number): void {
    if (this.phase !== "playing") return;
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= this.cache.length) return;
    if (!Number.isInteger(beltIndex) || !this.isVisible(beltIndex)) return;

    const block = this.belt[beltIndex];
    if (!block) return;

    this.cache[slotIndex] = block;
    this.belt[beltIndex] = null;
  }

  /**
   * Reports requests absorbed as the score, with the hit rate that says how well it was played.
   */
  result(): GameResult {
    const resolved = this.hits + this.misses;

    return {
      gameId: "cache-money",
      score: markOutOfPerfect(this.hits, this.perfectRun),
      stats: {
        hits: this.hits,
        misses: this.misses,
        hitRatePercent: resolved === 0 ? 0 : Math.round((this.hits / resolved) * 100),
        requestsRemaining: this.requestsRemaining,
        elapsedMs: Math.min(this.elapsedMs, this.config.roundMs),
        won: this.phase === "won" ? 1 : 0,
      },
    };
  }

  private get requestsRemaining(): number {
    return this.workload.reduce((total, row) => total + row.length, 0);
  }

  /**
   * The stretch of belt the player can see and reach, from what has just gone past to what is coming.
   *
   * Positions are carried along with their blocks because any of them can be taken, and a block has to
   * stay identifiable while the belt rolls underneath the player's hand. An empty position is one
   * whose block has already been taken.
   */
  private get visibleDisk(): BeltSlot[] {
    const { diskTrailing, diskLookahead } = this.config;

    return Array.from({ length: diskTrailing + 1 + diskLookahead }, (_, offset) => {
      const index = this.diskHead - diskTrailing + offset;
      return { block: index >= 0 ? (this.belt[index] ?? null) : null, index };
    });
  }

  /**
   * Whether a belt position is one the player can currently see, and therefore reach.
   */
  private isVisible(index: number): boolean {
    const { diskTrailing, diskLookahead } = this.config;

    return index >= this.diskHead - diskTrailing && index <= this.diskHead + diskLookahead;
  }

  /**
   * Moves the belt on, whether or not the player has done anything about it.
   */
  private advanceDisk(deltaMs: number): void {
    this.sinceDiskMs += deltaMs;

    while (this.sinceDiskMs >= this.config.diskAdvanceMs) {
      this.sinceDiskMs -= this.config.diskAdvanceMs;
      this.diskHead += 1;
    }
  }

  /**
   * Takes cells off the bottom of the workload and sends them falling.
   */
  private issueRequests(deltaMs: number): void {
    this.sinceDrainMs += deltaMs;

    while (this.sinceDrainMs >= this.config.requestIntervalMs) {
      this.sinceDrainMs -= this.config.requestIntervalMs;

      const bottom = this.workload[this.workload.length - 1];
      if (!bottom) return;

      const column = bottom.length - 1;
      const colour = bottom.pop();
      if (colour === undefined) return;

      this.requests.push({
        id: this.nextRequestId++,
        colour,
        column,
        arrivingInMs: this.config.requestTravelMs,
      });

      if (bottom.length === 0) this.workload.pop();
    }
  }

  /**
   * Ages every request in flight and resolves the ones that have arrived, exactly once each.
   */
  private landRequests(deltaMs: number): void {
    const stillFalling: Request[] = [];

    for (const request of this.requests) {
      const arrivingInMs = request.arrivingInMs - deltaMs;

      if (arrivingInMs > 0) {
        stillFalling.push({ ...request, arrivingInMs });
        continue;
      }

      this.absorb(request);
    }

    this.requests = stillFalling;
  }

  /**
   * Serves an arriving request from a matching fresh block, or counts it as a miss.
   */
  private absorb(request: Request): void {
    const line = this.cache.findIndex(
      (block) => block !== null && block.colour === request.colour && block.remaining > 0,
    );

    const served = line !== -1;

    if (served) {
      const block = this.cache[line] as Block;
      this.cache[line] = { colour: block.colour, remaining: block.remaining - 1 };
      this.hits += 1;
    } else {
      this.misses += 1;
    }

    this.resolved.push({
      id: request.id,
      colour: request.colour,
      column: request.column,
      served,
    });
  }

  /**
   * Decides whether the round is over, which it is on the miss limit, the clock, or a clear workload.
   */
  private judge(): void {
    if (this.misses >= this.config.missLimit) {
      this.phase = "lost";
      return;
    }

    if (this.requestsRemaining === 0 && this.requests.length === 0) {
      this.phase = "won";
      return;
    }

    if (this.elapsedMs >= this.config.roundMs) {
      this.phase = "lost";
    }
  }
}

/**
 * Builds the program's whole access stream phase by phase, before the round starts.
 *
 * It is built up front rather than each request being tagged as it is issued, because the stream is
 * on screen: a player can read what is coming and plan for it, and a stream that did not correspond
 * to what actually arrived would be a lie.
 */
function buildWorkload(config: CacheMoneyConfig, rng: Rng): BlockTag[][] {
  return config.bands.flatMap((band) => {
    const pool = weightedPool(band.weights);

    return Array.from({ length: band.rows }, () =>
      Array.from({ length: config.streamWidth }, () => pool[Math.floor(rng() * pool.length)]),
    );
  });
}

/**
 * Expands a band's relative weights into a pool that can be drawn from uniformly.
 */
function weightedPool(weights: WorkloadPhaseWeights): BlockTag[] {
  const pool: BlockTag[] = [];

  for (const colour of COLOUR_IDS) {
    const weight = weights[colour] ?? 0;
    for (let count = 0; count < weight; count += 1) pool.push(colour);
  }

  return pool;
}

type WorkloadPhaseWeights = CacheMoneyConfig["bands"][number]["weights"];

/**
 * Builds the disk from the tags the program actually asks for, in a shuffled but fair spread.
 *
 * Drawing it from the program's own stream means the block a player needs always turns up eventually.
 * A disk full of tags nothing ever requests would make the game unwinnable in a way nobody could
 * diagnose by looking at it.
 */
function buildBelt(
  config: CacheMoneyConfig,
  workload: readonly (readonly BlockTag[])[],
  rng: Rng,
): (Block | null)[] {
  const counts = new Map<BlockTag, number>();

  for (const row of workload) {
    for (const colour of row) counts.set(colour, (counts.get(colour) ?? 0) + 1);
  }

  const pool: Block[] = [];
  for (const [colour, count] of counts) {
    const blocks = Math.max(1, Math.round(count / config.servesPerLine));
    for (let made = 0; made < blocks; made += 1) {
      pool.push({ colour, remaining: config.servesPerLine });
    }
  }

  // long enough to outlast the round, because blocks are taken off it rather than cycled round again
  const needed =
    Math.ceil(config.roundMs / config.diskAdvanceMs) + config.diskLookahead + config.diskTrailing + 8;

  const belt: Block[] = [];
  while (belt.length < needed) belt.push(...pool);

  // fisher-yates so the order is reproducible from the seed but not grouped by colour
  for (let index = belt.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(rng() * (index + 1));
    [belt[index], belt[swapWith]] = [belt[swapWith], belt[index]];
  }

  return belt;
}
