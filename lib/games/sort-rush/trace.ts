/**
 * Complete step by step records of what a sorting algorithm did, computed before a round starts.
 *
 * The ghost CPU in Sort Rush does not sort live alongside the player. Its entire run is computed up
 * front and the core simply advances an index into the result, which turns "how much work has the
 * CPU done" into a subtraction rather than a second simulation running in lockstep with the first.
 * That makes the opponent trivially checkable, and it is the same shape Big-O Race needs later.
 */

/**
 * One thing an algorithm did, in terms the player's shelf can be replayed with.
 *
 * A comparison changes nothing and exists so that trace length reflects the work an algorithm
 * actually performs. A swap exchanges two positions, which is how bubble sort moves data. A write
 * puts a known value at a position, which is how merge sort moves data, since merging copies out of
 * a buffer rather than exchanging neighbours.
 */
export type SortStep =
  | { readonly kind: "compare"; readonly a: number; readonly b: number }
  | { readonly kind: "swap"; readonly a: number; readonly b: number }
  | { readonly kind: "write"; readonly index: number; readonly value: number };

/**
 * Replays a trace onto a copy of the values, which is the executable definition of a trace.
 *
 * A trace is correct exactly when replaying it sorts the input, so this is what the checks assert
 * against. The game itself never calls this, because the CPU's progress is a step count rather than
 * an array anyone looks at.
 */
export function replayTrace(values: readonly number[], steps: readonly SortStep[]): number[] {
  const replayed = [...values];

  for (const step of steps) {
    if (step.kind === "swap") {
      [replayed[step.a], replayed[step.b]] = [replayed[step.b], replayed[step.a]];
    } else if (step.kind === "write") {
      replayed[step.index] = step.value;
    }
  }

  return replayed;
}

/**
 * Records bubble sort, which is the opponent a player is meant to beat.
 *
 * Every comparison is recorded even when it leads to no exchange, because the comparisons are the
 * work: bubble sort's reputation comes from making roughly n squared of them, and a trace that only
 * counted exchanges would make it look far cheaper than it is.
 */
export function bubbleSortTrace(values: readonly number[]): SortStep[] {
  const work = [...values];
  const steps: SortStep[] = [];

  for (let pass = 0; pass < work.length; pass += 1) {
    for (let index = 0; index + 1 < work.length - pass; index += 1) {
      steps.push({ kind: "compare", a: index, b: index + 1 });

      if (work[index] > work[index + 1]) {
        steps.push({ kind: "swap", a: index, b: index + 1 });
        [work[index], work[index + 1]] = [work[index + 1], work[index]];
      }
    }
  }

  return steps;
}

/**
 * Records insertion sort, the middle opponent, which is bubble sort's better behaved cousin.
 *
 * It stops shifting the moment an element is in place rather than sweeping the whole shelf every
 * pass, so on a shelf that is partly ordered already it does noticeably less work than bubble sort
 * while still being quadratic. That makes it the right thing to race second: beating it needs a
 * method rather than luck, but it is not yet hopeless.
 */
export function insertionSortTrace(values: readonly number[]): SortStep[] {
  const work = [...values];
  const steps: SortStep[] = [];

  for (let sorted = 1; sorted < work.length; sorted += 1) {
    for (let index = sorted; index > 0; index -= 1) {
      steps.push({ kind: "compare", a: index - 1, b: index });

      if (work[index - 1] <= work[index]) break;

      steps.push({ kind: "swap", a: index - 1, b: index });
      [work[index - 1], work[index]] = [work[index], work[index - 1]];
    }
  }

  return steps;
}

/**
 * Records quicksort, the opponent a player is not meant to beat.
 *
 * At the size a person can actually hold in their head, merge sort is not the right boss: it copies
 * every element on every level, so its total work is close to what a careful human spends. Quicksort
 * partitions in place, so it moves almost nothing and its comparison count is already the good one.
 * That makes it genuinely cheaper here rather than cheaper only in the limit, which is what lets the
 * last round be lost on merit instead of on a handicap.
 */
export function quickSortTrace(values: readonly number[]): SortStep[] {
  const work = [...values];
  const steps: SortStep[] = [];

  const partition = (low: number, high: number): number => {
    const pivot = work[high];
    let boundary = low;

    for (let index = low; index < high; index += 1) {
      steps.push({ kind: "compare", a: index, b: high });

      if (work[index] <= pivot) {
        if (index !== boundary) {
          steps.push({ kind: "swap", a: boundary, b: index });
          [work[boundary], work[index]] = [work[index], work[boundary]];
        }
        boundary += 1;
      }
    }

    if (boundary !== high) {
      steps.push({ kind: "swap", a: boundary, b: high });
      [work[boundary], work[high]] = [work[high], work[boundary]];
    }

    return boundary;
  };

  const sort = (low: number, high: number): void => {
    if (low >= high) return;

    const pivot = partition(low, high);
    sort(low, pivot - 1);
    sort(pivot + 1, high);
  };

  sort(0, work.length - 1);

  return steps;
}

/**
 * Records merge sort, which sorts in fewer comparisons but pays for it in copying.
 *
 * Losing to this one is the lesson of the game, so its trace has to be honestly shorter rather than
 * shorter by fiat. Comparisons are recorded during merging and the merged run is written back one
 * position at a time, which is what merge sort really does, and the total lands well below bubble
 * sort's on the same input.
 */
export function mergeSortTrace(values: readonly number[]): SortStep[] {
  const work = [...values];
  const buffer = new Array<number>(work.length);
  const steps: SortStep[] = [];

  const merge = (low: number, middle: number, high: number): void => {
    let left = low;
    let right = middle;

    for (let target = low; target < high; target += 1) {
      if (left < middle && right < high) {
        steps.push({ kind: "compare", a: left, b: right });
        buffer[target] = work[left] <= work[right] ? work[left++] : work[right++];
      } else {
        buffer[target] = left < middle ? work[left++] : work[right++];
      }
    }

    for (let target = low; target < high; target += 1) {
      work[target] = buffer[target];
      steps.push({ kind: "write", index: target, value: work[target] });
    }
  };

  const sort = (low: number, high: number): void => {
    if (high - low < 2) return;

    const middle = (low + high) >> 1;
    sort(low, middle);
    sort(middle, high);
    merge(low, middle, high);
  };

  sort(0, work.length);

  return steps;
}
