/**
 * The one scale every game reports on, so that a single leaderboard means something.
 *
 * Before this, each game handed back whatever number its own rules happened to produce: Sort Rush
 * reported the opponent's leftover steps, Cache Money reported requests served, Big-O Race reported a
 * hundred a race. Those are all sensible numbers in isolation and completely incomparable side by
 * side, so a board sorting them together was really just a board of which game had the biggest units.
 *
 * Every game now reports a mark out of a thousand: how close the player came to a run worth calling
 * perfect at that game. A player can therefore look at a board with four games on it and know that
 * eight hundred is a better performance than six hundred, whichever machines those came from.
 *
 * The raw numbers have not gone anywhere. They still ride along in `stats`, which is what an end
 * screen should show, because "you served forty of the forty eight requests" tells a person something
 * that "eight hundred and thirty three" never will.
 */

/** A flawless run at any game, and the largest score the leaderboard will ever hold. */
export const PERFECT = 1000;

/**
 * Converts a game's own measure of a run into the shared mark out of a thousand.
 *
 * The result is clamped at both ends. Beating the target scores a full thousand rather than more,
 * because a leaderboard whose top entries exceed its own maximum invites the question of what the
 * maximum was for, and a run that somehow went negative scores nothing rather than dragging a player
 * below the floor.
 */
export function markOutOfPerfect(achieved: number, perfect: number): number {
  if (perfect <= 0) return 0;

  return Math.round(PERFECT * Math.min(1, Math.max(0, achieved / perfect)));
}
