/**
 * Checks for the race simulation.
 *
 * Two things here would fail quietly. A race whose winner turns on the input size teaches the
 * opposite of the notation printed on its labels, and a timeline that does not reach the finish
 * leaves a race that never ends. Both are asserted against the real configuration rather than
 * against invented racers, because it is the configuration that ships.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  BIG_O_RACE_CONFIG,
  GROWTH_PROBE_N,
  type Racer,
} from "../../../lib/games/big-o-race/config.ts";
import { simulateRace, slowestGrowing } from "../../../lib/games/big-o-race/race.ts";

const { racers, races, playbackMs, sampleIntervalMs } = BIG_O_RACE_CONFIG;

function racersOf(ids: readonly string[]): Racer[] {
  return ids.map((id) => {
    const racer = racers.find((entry) => entry.id === id);
    if (!racer) throw new Error(`no racer called ${id}`);
    return racer;
  });
}

function run(ids: readonly string[], n: number) {
  return simulateRace(racersOf(ids), n, playbackMs, sampleIntervalMs);
}

test("a larger cost finishes later", () => {
  const same = [
    { id: "small", label: "small", cost: () => 10 },
    { id: "large", label: "large", cost: () => 20 },
  ];

  assert.deepEqual(simulateRace(same, 8, playbackMs, sampleIntervalMs).order, ["small", "large"]);
});

test("the winner is first and every racer appears exactly once", () => {
  const { order } = run(["log", "root", "linear", "linearithmic", "quadratic"], 1000);

  assert.equal(order.length, 5);
  assert.equal(new Set(order).size, 5);
  assert.equal(order[0], "log", "the slowest growing cost wins");
});

test("the growth rate wins whatever the input size is", () => {
  for (const n of [2, 4, 16, 100, 100_000]) {
    assert.equal(run(["log", "linear"], n).order[0], "log", `log lost at n=${n}`);
    assert.equal(run(["linear", "quadratic"], n).order[0], "linear", `linear lost at n=${n}`);
    assert.equal(run(["root", "linear"], n).order[0], "root", `root lost at n=${n}`);
  }
});

test("every race is won by the slowest growing racer in it", () => {
  for (const race of races) {
    const { order, finishTimes } = run(race.racerIds, race.n);

    assert.equal(
      order[0],
      slowestGrowing(racersOf(race.racerIds), GROWTH_PROBE_N),
      `a race at n=${race.n} was not decided by growth, times ${JSON.stringify(finishTimes)}`,
    );
  }
});

test("no configured race changes its winner when the input size changes", () => {
  for (const race of races) {
    const expected = run(race.racerIds, race.n).order[0];

    for (const n of [2, 8, 64, 1000, 1_000_000]) {
      assert.equal(
        run(race.racerIds, n).order[0],
        expected,
        `${race.racerIds.join(" against ")} changed winner at n=${n}, which Big-O does not allow`,
      );
    }
  }
});

test("progress starts at zero and ends at one for every racer", () => {
  const { timeline } = run(["log", "linear", "quadratic"], 500);
  const first = timeline[0];
  const last = timeline[timeline.length - 1];

  for (const id of ["log", "linear", "quadratic"]) {
    assert.equal(first.progress[id], 0);
    assert.equal(last.progress[id], 1);
  }
});

test("progress never decreases and never leaves the zero to one range", () => {
  const { timeline } = run(["log", "linear", "quadratic"], 500);

  timeline.forEach((sample, index) => {
    for (const [id, value] of Object.entries(sample.progress)) {
      assert.ok(value >= 0 && value <= 1, `${id} was at ${value}`);
      if (index > 0) assert.ok(value >= timeline[index - 1].progress[id]);
    }
  });
});

test("the winner reaches the finish before anybody else", () => {
  const { order, timeline } = run(["log", "linear", "quadratic"], 500);
  const reachedAt = (id: string) => timeline.findIndex((sample) => sample.progress[id] >= 1);

  assert.ok(reachedAt(order[0]) < reachedAt(order[order.length - 1]));
});

test("a race whose finish times are enormous still plays back within the window", () => {
  const { timeline } = run(["linearithmic", "quadratic"], 1_000_000);

  assert.equal(timeline[timeline.length - 1].elapsed, 1);
  for (const value of Object.values(timeline[timeline.length - 1].progress)) {
    assert.equal(value, 1, "playback is normalised, so the window is always enough");
  }
});

test("the same inputs produce the same race, and the racers are left alone", () => {
  const before = racers.map((racer) => ({ id: racer.id, cost: racer.cost(64) }));

  assert.deepEqual(run(["log", "linear"], 64), run(["log", "linear"], 64));
  assert.deepEqual(
    racers.map((racer) => ({ id: racer.id, cost: racer.cost(64) })),
    before,
  );
});

test("a tie is broken the same way every time", () => {
  const tied = [
    { id: "beta", label: "beta", cost: () => 10 },
    { id: "alpha", label: "alpha", cost: () => 10 },
  ];

  assert.deepEqual(
    simulateRace(tied, 8, playbackMs, sampleIntervalMs).order,
    simulateRace(tied, 8, playbackMs, sampleIntervalMs).order,
  );
});
