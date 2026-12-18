/**
 * Checks for the leaderboard's shape, which is the part that decides what a booth screen shows.
 *
 * The failure these protect against is quiet rather than loud: a board that silently disappears
 * when nobody has played a game, or one whose order changes between refreshes, looks like a working
 * leaderboard right up until someone notices it moving.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { buildLeaderboard, type LeaderboardGame } from "../../lib/scores/leaderboard.ts";
import type { ScoreEntry } from "../../lib/scores/types.ts";

const GAMES: readonly LeaderboardGame[] = [
  { id: "first-game", title: "First Game" },
  { id: "second-game", title: "Second Game" },
  { id: "third-game", title: "Third Game" },
];

function entry(gameId: string, score: number): ScoreEntry {
  return {
    gameId,
    name: `player${score}`,
    score,
    id: `${gameId}-${score}`,
    createdAt: "2026-08-06T00:00:00.000Z",
  };
}

test("every registered game gets a board", () => {
  const boards = buildLeaderboard(GAMES, new Map([["first-game", [entry("first-game", 10)]]]));

  assert.equal(boards.length, GAMES.length);
  assert.deepEqual(
    boards.map((board) => board.gameId),
    ["first-game", "second-game", "third-game"],
  );
});

test("a game with no scores gets an empty board rather than being omitted", () => {
  const boards = buildLeaderboard(GAMES, new Map());

  assert.equal(boards.length, GAMES.length);
  for (const board of boards) {
    assert.deepEqual(board.entries, []);
  }
});

test("boards follow the order the games were given, whatever the scores are", () => {
  const sparse = buildLeaderboard(GAMES, new Map([["third-game", [entry("third-game", 99)]]]));
  const dense = buildLeaderboard(
    GAMES,
    new Map([
      ["first-game", [entry("first-game", 1)]],
      ["second-game", [entry("second-game", 500)]],
    ]),
  );

  assert.deepEqual(
    sparse.map((board) => board.gameId),
    dense.map((board) => board.gameId),
  );
});

test("entries for an unregistered game are excluded", () => {
  const boards = buildLeaderboard(
    GAMES,
    new Map([
      ["first-game", [entry("first-game", 10)]],
      ["retired-game", [entry("retired-game", 9999)]],
    ]),
  );

  assert.equal(boards.length, GAMES.length);
  assert.ok(!boards.some((board) => board.gameId === "retired-game"));
});

test("each board carries the game's title", () => {
  const boards = buildLeaderboard(GAMES, new Map());

  assert.deepEqual(
    boards.map((board) => board.title),
    ["First Game", "Second Game", "Third Game"],
  );
});

test("entries are passed through in the order they were given", () => {
  const ordered = [entry("first-game", 30), entry("first-game", 20), entry("first-game", 10)];
  const [board] = buildLeaderboard(GAMES, new Map([["first-game", ordered]]));

  assert.deepEqual(
    board.entries.map((found) => found.score),
    [30, 20, 10],
  );
});

test("no games means no boards rather than an error", () => {
  assert.deepEqual(buildLeaderboard([], new Map()), []);
});
