/**
 * Every tunable number and every conflict card for Merge Conflict, in one place.
 *
 * The rules in `logic.ts` read all of their numbers from here, so the game can be retuned during
 * booth day without anyone reading a line of logic. The deck is data for the same reason: adding a
 * card is appending an object literal, and it must never require a change to the core.
 */

/**
 * The three answers a player can give, where `rewrite` means neither side satisfies the intent.
 *
 * A rewrite card is not a special case in the scoring path. It is simply a card whose correct
 * answer happens to be the third option, which keeps the scoring branch down to one comparison.
 */
import { MEANING, SURFACE } from "../palette.ts";

export type ConflictSide = "left" | "right" | "rewrite";

/**
 * One merge conflict put to the player.
 *
 * The `intent` line is what makes exactly one answer correct, so no card ships without one. The
 * `band` orders cards by how hard they are to judge, from one upward, and is what stops a nervous
 * stranger meeting a trap card first.
 */
export type ConflictCard = {
  id: string;
  intent: string;
  left: string;
  right: string;
  correct: ConflictSide;
  band: number;
};

/**
 * The few colours the game needs in order to be playable rather than to look designed.
 *
 * Telling the two sides apart and seeing whether an answer landed are gameplay, so these are here
 * as hex values rather than in a stylesheet. The frontend pass will replace all of them.
 */
export type MergeConflictColours = {
  panel: number;
  rewrite: number;
  correct: number;
  incorrect: number;
};

export type MergeConflictConfig = {
  roundMs: number;
  pointsPerCorrect: number;
  streakBonusPerStep: number;
  maxStreakMultiplier: number;
  feedbackMs: number;
  colours: MergeConflictColours;
  deck: readonly ConflictCard[];
};

/**
 * Cards ordered by band, from differences anyone can judge to cards where both sides are wrong.
 *
 * Band one contradicts the intent outright. Band two is a real logic difference, the kind that
 * reaches production. Band three is the trap, where the answer is rewrite.
 */
const DECK: readonly ConflictCard[] = [
  {
    id: "discount-once",
    intent: "The discount should be applied exactly once.",
    left: "total = price - discount",
    right: "total = price - discount - discount",
    correct: "left",
    band: 1,
  },
  {
    id: "return-updated",
    intent: "Return the list after adding the item to it.",
    left: "items.push(item); return items",
    right: "items.push(item); return oldItems",
    correct: "left",
    band: 1,
  },
  {
    id: "admin-only",
    intent: "Only an admin may delete a post.",
    left: "if (user.isAdmin) delete(post)",
    right: "if (user.isAdmin || true) delete(post)",
    correct: "left",
    band: 1,
  },
  {
    id: "greet-by-name",
    intent: "Greet the user by their actual name.",
    left: 'greet("Hello, " + user.name)',
    right: 'greet("Hello, user.name")',
    correct: "left",
    band: 1,
  },
  {
    id: "count-everything",
    intent: "Count every item in the cart.",
    left: "return cart.length",
    right: "return cart.length - 1",
    correct: "left",
    band: 1,
  },
  {
    id: "save-then-close",
    intent: "Save the file before closing it.",
    left: "close(file); save(file)",
    right: "save(file); close(file)",
    correct: "right",
    band: 1,
  },
  {
    id: "inclusive-range",
    intent: "The range must include the last day.",
    left: "for (d = start; d < end; d++)",
    right: "for (d = start; d <= end; d++)",
    correct: "right",
    band: 2,
  },
  {
    id: "charge-after-check",
    intent: "Charge the card only once the stock check has passed.",
    left: "charge(card); if (!inStock) refund(card)",
    right: "if (inStock) charge(card)",
    correct: "right",
    band: 2,
  },
  {
    id: "average-of-none",
    intent: "Average the scores, and cope with there being none.",
    left: "return sum / scores.length",
    right: "return scores.length ? sum / scores.length : 0",
    correct: "right",
    band: 2,
  },
  {
    id: "trim-before-check",
    intent: "Trim the name before deciding whether it is empty.",
    left: "if (name.trim() === '') reject()",
    right: "if (name === '') reject(); name = name.trim()",
    correct: "left",
    band: 2,
  },
  {
    id: "three-attempts",
    intent: "Attempt the request three times in total.",
    left: "for (i = 0; i < 3; i++) attempt()",
    right: "attempt(); for (i = 0; i < 3; i++) attempt()",
    correct: "left",
    band: 2,
  },
  {
    id: "keep-the-best",
    intent: "Keep the highest score, not the most recent one.",
    left: "best = score",
    right: "best = Math.max(best, score)",
    correct: "right",
    band: 2,
  },
  {
    id: "price-in-cents",
    intent: "Store the price in whole cents, with no rounding error.",
    left: "price = 19.99",
    right: "price = 19.99 * 100",
    correct: "rewrite",
    band: 3,
  },
  {
    id: "defensive-copy",
    intent: "Return a copy, so the caller cannot mutate ours.",
    left: "return items",
    right: "items.push(extra); return items",
    correct: "rewrite",
    band: 3,
  },
  {
    id: "one-email",
    intent: "Email the user exactly once per order.",
    left: "orders.forEach(o => email(user))",
    right: "email(user); orders.forEach(o => email(user))",
    correct: "rewrite",
    band: 3,
  },
  {
    id: "constant-time-compare",
    intent: "Compare the two passwords in constant time.",
    left: "if (a === b)",
    right: "if (a == b)",
    correct: "rewrite",
    band: 3,
  },
  {
    id: "always-close",
    intent: "Close the connection whether or not the query throws.",
    left: "query(); close()",
    right: "try { query() } catch {}",
    correct: "rewrite",
    band: 3,
  },
  {
    id: "sort-a-copy",
    intent: "Sort ascending without changing the caller's array.",
    left: "return values.sort()",
    right: "values.sort(); return values",
    correct: "rewrite",
    band: 3,
  },
];

export const MERGE_CONFLICT_CONFIG: MergeConflictConfig = {
  roundMs: 60_000,
  pointsPerCorrect: 100,
  streakBonusPerStep: 0.25,
  maxStreakMultiplier: 3,
  feedbackMs: 600,
  colours: {
    panel: SURFACE.inert,
    rewrite: SURFACE.inertLit,
    correct: MEANING.good,
    incorrect: MEANING.bad,
  },
  deck: DECK,
};

/**
 * How long the countdown before the round runs for, so nobody is dropped straight into a live clock.
 *
 * It matches the other three games exactly. A player who has already stood at one machine should not
 * have to learn a second set of timings at the next one.
 */
export const COUNTDOWN_MS = 5000;
