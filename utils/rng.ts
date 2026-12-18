/**
 * Seeded randomness, so that a round can be replayed exactly.
 *
 * Game cores are forbidden from calling `Math.random` because a rule that depends on unseeded
 * randomness cannot be checked: the same input would produce a different answer on every run. Every
 * core therefore takes one of these generators in its constructor, a scene seeds it from the clock,
 * and a check seeds it with a literal and asserts an exact outcome.
 */

export type Rng = () => number;

/**
 * Builds a generator producing the same sequence of numbers in the range zero to one for a seed.
 *
 * The algorithm is mulberry32, chosen because it is nine lines, has no state beyond a single
 * integer, and is far better distributed than the seeded generators people usually write from
 * memory. We are not doing cryptography, and this is the whole dependency.
 */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let drawn = Math.imul(state ^ (state >>> 15), 1 | state);
    drawn = (drawn + Math.imul(drawn ^ (drawn >>> 7), 61 | drawn)) ^ drawn;
    return ((drawn ^ (drawn >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a new array holding the given values in a random order, leaving the input untouched.
 *
 * The generator is a parameter rather than something this function creates, so that a caller
 * shuffling several things in one round gets one reproducible sequence rather than several
 * independent ones. This is a Fisher-Yates shuffle, which is the one that is actually uniform.
 */
export function shuffle<T>(values: readonly T[], rng: Rng): T[] {
  const shuffled = [...values];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(rng() * (index + 1));
    [shuffled[index], shuffled[swapWith]] = [shuffled[swapWith], shuffled[index]];
  }

  return shuffled;
}
