/**
 * Checks for the rules the score service enforces at the trust boundary.
 *
 * These cover the cases that would let bad data onto a leaderboard, plus the ranking arithmetic,
 * because those are the parts that would fail silently rather than loudly. They run against the
 * in-memory store, so they need no cluster, no network, and no credentials.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { ScoreService, ScoreValidationError } from "../../lib/scores/service.ts";
import { MemoryScoreStore } from "../../lib/scores/store.ts";

const NOW = new Date("2026-08-06T00:00:00.000Z");

// the service is told which identifiers are playable, so these checks invent their own and never
// depend on which games happen to exist in the registry today
const GAME_ID = "test-game";
const OTHER_GAME_ID = "other-game";

const GAMES = [
  { id: GAME_ID, title: "Test Game" },
  { id: OTHER_GAME_ID, title: "Other Game" },
];

function newService() {
  return new ScoreService(new MemoryScoreStore(), GAMES);
}

function submit(service: ScoreService, score: number, name = "anon") {
  return service.submit({ gameId: GAME_ID, name, score }, NOW, `id-${score}-${name}`);
}

test("accepts a valid submission and ranks it first when it is the only one", async () => {
  const { entry, rank } = await submit(newService(), 10);

  assert.equal(entry.gameId, GAME_ID);
  assert.equal(entry.score, 10);
  assert.equal(entry.createdAt, NOW.toISOString());
  assert.equal(rank, 1);
});

test("ranks a higher score above one already stored", async () => {
  const service = newService();

  await submit(service, 10, "first");
  const { rank } = await submit(service, 25, "second");

  assert.equal(rank, 1);
  assert.deepEqual(
    (await service.top(GAME_ID)).map((entry) => entry.score),
    [25, 10],
  );
});

test("ranks a lower score below one already stored", async () => {
  const service = newService();

  await submit(service, 25, "first");
  const { rank } = await submit(service, 10, "second");

  assert.equal(rank, 2);
});

test("rejects an unknown game", async () => {
  await assert.rejects(
    newService().submit({ gameId: "nope", name: "anon", score: 1 }, NOW, "id"),
    ScoreValidationError,
  );
});

test("rejects a missing name, a blank name, and an overlong name", async () => {
  const service = newService();

  for (const name of [undefined, "", "   ", "x".repeat(17)]) {
    await assert.rejects(
      service.submit({ gameId: GAME_ID, name, score: 1 }, NOW, "id"),
      ScoreValidationError,
      `expected ${JSON.stringify(name)} to be rejected`,
    );
  }
});

test("rejects scores that are not finite non negative numbers", async () => {
  const service = newService();

  for (const score of [undefined, "5", Number.NaN, Number.POSITIVE_INFINITY, -1]) {
    await assert.rejects(
      service.submit({ gameId: GAME_ID, name: "anon", score }, NOW, "id"),
      ScoreValidationError,
      `expected ${String(score)} to be rejected`,
    );
  }
});

test("rejects a body that is not an object", async () => {
  await assert.rejects(newService().submit("nope", NOW, "id"), ScoreValidationError);
});

test("rejects stats that are not all numbers", async () => {
  await assert.rejects(
    newService().submit(
      { gameId: GAME_ID, name: "anon", score: 1, stats: { accuracy: "high" } },
      NOW,
      "id",
    ),
    ScoreValidationError,
  );
});

test("trims the stored name", async () => {
  const { entry } = await submit(newService(), 1, "  spaced  ");

  assert.equal(entry.name, "spaced");
});

test("clamps the top limit rather than trusting it", async () => {
  const service = newService();

  for (let score = 1; score <= 12; score += 1) {
    await submit(service, score, `player${score}`);
  }

  assert.equal((await service.top(GAME_ID)).length, 10);
  assert.equal((await service.top(GAME_ID, 3)).length, 3);
  assert.equal((await service.top(GAME_ID, 0)).length, 10);
  assert.equal((await service.top(GAME_ID, -5)).length, 1);
});

test("the leaderboard returns a board for every playable game", async () => {
  const service = newService();

  await submit(service, 10);
  const boards = await service.leaderboard();

  assert.deepEqual(
    boards.map((board) => board.gameId),
    [GAME_ID, OTHER_GAME_ID],
  );
  assert.equal(boards[1].entries.length, 0);
});

test("the leaderboard orders each board by descending score", async () => {
  const service = newService();

  await submit(service, 10, "middle");
  await submit(service, 50, "highest");
  await submit(service, 1, "lowest");

  const [board] = await service.leaderboard();

  assert.deepEqual(
    board.entries.map((entry) => entry.score),
    [50, 10, 1],
  );
});

test("the leaderboard respects the requested limit and clamps a nonsensical one", async () => {
  const service = newService();

  for (let score = 1; score <= 12; score += 1) {
    await submit(service, score, `player${score}`);
  }

  assert.equal((await service.leaderboard(5))[0].entries.length, 5);
  assert.equal((await service.leaderboard())[0].entries.length, 10);
  assert.equal((await service.leaderboard(0))[0].entries.length, 10);
  assert.equal((await service.leaderboard(-5))[0].entries.length, 1);
});

test("the leaderboard reports a game nobody has played as an empty board", async () => {
  const boards = await newService().leaderboard();

  assert.equal(boards.length, GAMES.length);
  for (const board of boards) {
    assert.deepEqual(board.entries, []);
  }
});
