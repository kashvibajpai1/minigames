/**
 * The rules governing which scores we accept and how they are ranked.
 *
 * This lives here rather than in the route handler because validation is a domain rule, not an
 * HTTP concern, and because more than one caller will eventually need it. The service depends on
 * the `ScoreStore` port and has no idea which adapter is behind it.
 */

import { buildLeaderboard, type LeaderboardBoard, type LeaderboardGame } from "./leaderboard.ts";
import type { ScoreStore } from "./store.ts";
import type { ScoreEntry, ScoreSubmission } from "./types.ts";

export const MAX_NAME_LENGTH = 16;
export const DEFAULT_TOP_LIMIT = 10;
export const MAX_TOP_LIMIT = 100;

// ranks past this depth all report the same number, raise it if a booth day ever needs it
const RANK_SCAN_DEPTH = 500;

/**
 * Brings a caller supplied limit into range, falling back to the default rather than refusing.
 *
 * A limit arrives from a query string, so it can be absent, zero, negative, or enormous. None of
 * those is worth a 400 when a sensible number is obvious, and clamping in one place is what stops
 * `top` and `leaderboard` drifting apart on what counts as sensible.
 */
function clampLimit(limit: number): number {
  return Math.min(Math.max(Math.trunc(limit) || DEFAULT_TOP_LIMIT, 1), MAX_TOP_LIMIT);
}

/**
 * Raised when a submission fails validation, so that callers can map it to a 400 response.
 *
 * A distinct class lets the route handler tell the difference between input the player got wrong
 * and a genuine server fault, without inspecting message strings.
 */
export class ScoreValidationError extends Error {}

/**
 * Validates, stores, and ranks scores on behalf of whichever caller is asking.
 */
export class ScoreService {
  private readonly store: ScoreStore;
  private readonly games: readonly LeaderboardGame[];
  private readonly knownGameIds: ReadonlySet<string>;

  /**
   * Takes both of its collaborators rather than reaching for either of them.
   *
   * The playable games arrive here instead of being read from the registry, because "reject a
   * submission naming a game we do not run" is a rule about a list, not a rule about our registry
   * module. Passing the list in keeps this service usable without any game existing at all, which
   * is what lets its checks name their own identifiers.
   *
   * Only the identifier and the title are asked for, which the registry's richer entries satisfy
   * structurally, so nothing here ever learns that a game has a scene to load.
   *
   * The fields are written out rather than declared as constructor parameter properties, because
   * Node's type stripping rejects that form and the checks in this project run under it.
   */
  constructor(store: ScoreStore, games: readonly LeaderboardGame[]) {
    this.store = store;
    this.games = games;
    this.knownGameIds = new Set(games.map((game) => game.id));
  }

  /**
   * Accepts an untrusted submission, stores it, and reports where it landed on the board.
   *
   * The input is typed as `unknown` on purpose. This is a trust boundary, so the shape is proven
   * here rather than assumed from a type annotation that the network cannot enforce.
   */
  async submit(input: unknown, now: Date, id: string): Promise<{ entry: ScoreEntry; rank: number }> {
    const submission = this.validate(input);
    const entry: ScoreEntry = { ...submission, id, createdAt: now.toISOString() };

    await this.store.add(entry);

    const ranked = await this.store.top(entry.gameId, RANK_SCAN_DEPTH);
    const position = ranked.findIndex((candidate) => candidate.id === entry.id);

    return { entry, rank: position === -1 ? ranked.length : position + 1 };
  }

  /**
   * Returns the leading entries for a game, clamping the requested limit to something sensible.
   */
  async top(gameId: string, limit: number = DEFAULT_TOP_LIMIT): Promise<ScoreEntry[]> {
    if (!this.knownGameIds.has(gameId)) {
      throw new ScoreValidationError(`Unknown game: ${gameId}`);
    }

    return this.store.top(gameId, clampLimit(limit));
  }

  /**
   * Returns every playable game's board in one call, for the index page and the scores endpoint.
   *
   * This reads each game once rather than in a single aggregation. Six small indexed reads against
   * a cluster rated at roughly a hundred operations per second, refreshed every few seconds by a
   * handful of booth laptops, is nowhere near a limit worth designing around, and keeping it to the
   * existing `top` means no store adapter needs a new method to support the leaderboard.
   *
   * one read per game, replace with a single aggregation pipeline if the cluster's
   * operations per second ever becomes the thing that limits the booth
   */
  async leaderboard(limit: number = DEFAULT_TOP_LIMIT): Promise<LeaderboardBoard[]> {
    const safeLimit = clampLimit(limit);

    const entriesByGame = new Map(
      await Promise.all(
        this.games.map(
          async (game) => [game.id, await this.store.top(game.id, safeLimit)] as const,
        ),
      ),
    );

    return buildLeaderboard(this.games, entriesByGame);
  }

  /**
   * The single booth leaderboard: the best runs at the arcade, whichever machine they came from.
   *
   * There is one board rather than one per game because every game now reports a mark out of a
   * thousand, so the numbers are finally comparable and four separate boards would be splitting one
   * ranking into four for no reason.
   *
   * Taking each game's top few and merging them is correct rather than an approximation: the overall
   * top `n` can contain at most `n` entries from any single game, so asking each game for `n` cannot
   * miss one. That is what keeps this on the existing `top` and out of the store adapters.
   */
  async overall(limit: number = DEFAULT_TOP_LIMIT): Promise<ScoreEntry[]> {
    const safeLimit = clampLimit(limit);
    const boards = await this.leaderboard(safeLimit);

    return boards
      .flatMap((board) => board.entries)
      .sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt))
      .slice(0, safeLimit);
  }

  private validate(input: unknown): ScoreSubmission {
    if (typeof input !== "object" || input === null) {
      throw new ScoreValidationError("Body must be a JSON object.");
    }

    const { gameId, name, score, stats } = input as Record<string, unknown>;

    if (typeof gameId !== "string" || !this.knownGameIds.has(gameId)) {
      throw new ScoreValidationError(`Unknown game: ${String(gameId)}`);
    }

    if (typeof name !== "string" || name.trim().length === 0) {
      throw new ScoreValidationError("A name is required.");
    }

    if (name.trim().length > MAX_NAME_LENGTH) {
      throw new ScoreValidationError(`A name may be at most ${MAX_NAME_LENGTH} characters.`);
    }

    if (typeof score !== "number" || !Number.isFinite(score) || score < 0) {
      throw new ScoreValidationError("Score must be a finite number of zero or more.");
    }

    return { gameId, name: name.trim(), score, stats: this.validateStats(stats) };
  }

  private validateStats(stats: unknown): Record<string, number> | undefined {
    if (stats === undefined) return undefined;

    if (typeof stats !== "object" || stats === null || Array.isArray(stats)) {
      throw new ScoreValidationError("Stats must be an object of numbers.");
    }

    for (const value of Object.values(stats)) {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new ScoreValidationError("Stats must be an object of numbers.");
      }
    }

    return stats as Record<string, number>;
  }
}
