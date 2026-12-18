/**
 * Checks for the sorting traces that drive the ghost CPU.
 *
 * The trace is the opponent, so if it is wrong the game is either unwinnable or trivially winnable
 * and nobody can tell which by looking. Replaying a trace and asserting the result is sorted is the
 * check that matters, because it proves the recorded steps describe a real algorithm rather than a
 * plausible looking list.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  bubbleSortTrace,
  insertionSortTrace,
  mergeSortTrace,
  quickSortTrace,
  replayTrace,
  type SortStep,
} from "../../../lib/games/sort-rush/trace.ts";

const SHUFFLED = [5, 3, 8, 1, 9, 2, 7, 4];
const REVERSED = [8, 7, 6, 5, 4, 3, 2, 1];
const SORTED = [1, 2, 3, 4, 5, 6, 7, 8];

const TRACERS = [
  { name: "bubbleSortTrace", trace: bubbleSortTrace },
  { name: "insertionSortTrace", trace: insertionSortTrace },
  { name: "mergeSortTrace", trace: mergeSortTrace },
  { name: "quickSortTrace", trace: quickSortTrace },
];

function ascending(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

for (const { name, trace } of TRACERS) {
  test(`${name} produces a trace that sorts its input when replayed`, () => {
    for (const input of [SHUFFLED, REVERSED, SORTED, [2, 1], [42]]) {
      assert.deepEqual(replayTrace(input, trace(input)), ascending(input));
    }
  });

  test(`${name} leaves the caller's array untouched`, () => {
    const input = [...SHUFFLED];

    trace(input);

    assert.deepEqual(input, SHUFFLED);
  });

  test(`${name} references only valid indices`, () => {
    for (const step of trace(SHUFFLED)) {
      if (step.kind === "write") {
        assert.ok(step.index >= 0 && step.index < SHUFFLED.length, `bad index ${step.index}`);
      } else {
        assert.ok(step.a >= 0 && step.a < SHUFFLED.length, `bad index ${step.a}`);
        assert.ok(step.b >= 0 && step.b < SHUFFLED.length, `bad index ${step.b}`);
        assert.notEqual(step.a, step.b, "a comparison or swap needs two distinct positions");
      }
    }
  });

  test(`${name} is deterministic`, () => {
    assert.deepEqual(trace(SHUFFLED), trace([...SHUFFLED]));
  });

  test(`${name} produces some work for an unsorted input`, () => {
    assert.ok(trace(SHUFFLED).length > 0);
  });
}

test("bubble sort makes no exchanges on an already sorted input", () => {
  const swaps = bubbleSortTrace(SORTED).filter((step) => step.kind === "swap");

  assert.equal(swaps.length, 0);
});

test("bubble sort compares every pair once on a reversed input", () => {
  const comparisons = bubbleSortTrace(REVERSED).filter((step) => step.kind === "compare");

  // eight choose two, which is the textbook worst case for eight elements
  assert.equal(comparisons.length, 28);
});

test("merge sort does less work than bubble sort on the same reversed input", () => {
  assert.ok(
    mergeSortTrace(REVERSED).length < bubbleSortTrace(REVERSED).length,
    "losing to merge sort is the lesson, so its trace has to actually be shorter",
  );
});

test("replaying only the comparisons changes nothing", () => {
  const comparisons: SortStep[] = bubbleSortTrace(SHUFFLED).filter(
    (step) => step.kind === "compare",
  );

  assert.deepEqual(replayTrace(SHUFFLED, comparisons), SHUFFLED);
});

test("insertion sort stops early on a shelf that is already in order", () => {
  assert.equal(insertionSortTrace(SORTED).length, SORTED.length - 1, "one comparison per position");
});

test("quicksort needs fewer operations than merge sort at a size a person can play", () => {
  assert.ok(
    quickSortTrace(SHUFFLED).length < mergeSortTrace(SHUFFLED).length,
    "partitioning in place moves far less data than merging through a buffer",
  );
});

test("quicksort needs fewer operations than bubble sort", () => {
  assert.ok(quickSortTrace(SHUFFLED).length < bubbleSortTrace(SHUFFLED).length);
});

for (const { name, trace } of TRACERS) {
  test(`${name} counts its comparisons as work, not just its data movement`, () => {
    const comparisons = trace(SHUFFLED).filter((step) => step.kind === "compare").length;

    assert.ok(comparisons > 0, "an opponent that compared for free would be racing at half price");
  });
}

test("an in place sort spends most of its budget asking rather than moving", () => {
  for (const trace of [bubbleSortTrace, insertionSortTrace, quickSortTrace]) {
    const steps = trace(SHUFFLED);
    const comparisons = steps.filter((step) => step.kind === "compare").length;

    assert.ok(
      comparisons > steps.length - comparisons,
      "sorting in place barely moves anything, so nearly all of the cost is in the questions",
    );
  }
});

test("merge sort is the exception, and that is exactly why it is not the boss", () => {
  const steps = mergeSortTrace(SHUFFLED);
  const comparisons = steps.filter((step) => step.kind === "compare").length;

  assert.ok(
    steps.length - comparisons > comparisons,
    "merge sort asks few questions and then pays it all back in copying, which is its whole problem",
  );
  assert.ok(
    steps.length > quickSortTrace(SHUFFLED).length,
    "and that copying is what leaves it costing more than quicksort at a size a person can play",
  );
});

test("the opponent's budget is everything it does, asking included", () => {
  const steps = bubbleSortTrace(REVERSED);
  const kinds = { compare: 0, swap: 0, write: 0 };

  for (const step of steps) kinds[step.kind] += 1;

  assert.equal(steps.length, kinds.compare + kinds.swap + kinds.write);
  assert.equal(kinds.compare, 28, "eight choose two, every pair checked once");
});
