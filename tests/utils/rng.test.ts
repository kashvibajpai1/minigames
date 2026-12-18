/**
 * Checks for the seeded generator and the shuffle built on it.
 *
 * These matter more than their size suggests, because every game's reproducibility rests on them.
 * If the generator stops being deterministic, every other check in the project starts failing for
 * reasons that have nothing to do with the rule it was written to protect.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRng, shuffle } from "../../utils/rng.ts";

test("the same seed produces the same sequence", () => {
  const first = createRng(42);
  const second = createRng(42);

  const drawn = Array.from({ length: 20 }, () => first());

  assert.deepEqual(
    drawn,
    drawn.map(() => second()),
  );
});

test("different seeds produce different sequences", () => {
  const first = createRng(1);
  const second = createRng(2);

  assert.notDeepEqual(
    Array.from({ length: 20 }, () => first()),
    Array.from({ length: 20 }, () => second()),
  );
});

test("every drawn number falls between zero and one", () => {
  const rng = createRng(7);

  for (let draw = 0; draw < 500; draw += 1) {
    const value = rng();
    assert.ok(value >= 0 && value < 1, `${value} is outside the expected range`);
  }
});

test("shuffle preserves the input's elements", () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8];
  const shuffled = shuffle(values, createRng(3));

  assert.deepEqual([...shuffled].sort((a, b) => a - b), values);
});

test("shuffle leaves the caller's array untouched", () => {
  const values = [1, 2, 3, 4, 5];

  shuffle(values, createRng(3));

  assert.deepEqual(values, [1, 2, 3, 4, 5]);
});

test("shuffle reorders the values for at least some seeds", () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8];
  const seeds = [1, 2, 3, 4, 5];

  assert.ok(
    seeds.some((seed) => !isSameOrder(shuffle(values, createRng(seed)), values)),
    "no seed produced a different order, which means shuffle is not shuffling",
  );
});

function isSameOrder(left: readonly number[], right: readonly number[]): boolean {
  return left.every((value, index) => value === right[index]);
}
