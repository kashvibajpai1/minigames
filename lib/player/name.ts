/**
 * Where a player's name is kept between visiting the index page and finishing a round.
 *
 * This is browser only. It exists so that the form that writes the name and the canvas that posts
 * it agree on one key and one fallback, rather than repeating a string literal in two components
 * and discovering they disagree when a leaderboard fills up with the wrong thing.
 *
 * A laptop remembers one name, which is close to correct at a booth: the person at the keyboard is
 * the person playing, and changing it is one edit on the index page rather than a settings screen.
 */

export const PLAYER_NAME_KEY = "wit-minigames.player-name";

/**
 * The name used when nobody has set one, matching what scores were posted under before the form.
 */
export const ANONYMOUS_NAME = "anon";

/**
 * Reads the stored name, falling back to the anonymous one so a player can always just play.
 *
 * Returns the fallback rather than throwing when storage is unavailable, which happens in a private
 * window and in any server rendering pass, because neither is a reason to refuse a score.
 */
export function readPlayerName(): string {
  try {
    return window.localStorage.getItem(PLAYER_NAME_KEY)?.trim() || ANONYMOUS_NAME;
  } catch {
    return ANONYMOUS_NAME;
  }
}

/**
 * The name exactly as stored, or null when nobody has set one.
 *
 * Separate from `readPlayerName` because the two callers want different things. A score being posted
 * wants a usable name and is happy with the fallback; a form showing a player who they are must be
 * able to say that nobody has chosen yet, and "anon" would be a lie.
 */
export function readStoredName(): string | null {
  try {
    return window.localStorage.getItem(PLAYER_NAME_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * What a form renders before it has a browser to read, which is nobody.
 */
export function readStoredNameOnServer(): string | null {
  return null;
}

const NAME_CHANGED = "wit-minigames.player-name-changed";

/**
 * Stores a name and tells anything watching that it changed.
 *
 * The event is what makes this an external store rather than a value one component happens to own,
 * which is what lets a form subscribe to it instead of copying it into React state inside an effect.
 */
export function writePlayerName(name: string): void {
  window.localStorage.setItem(PLAYER_NAME_KEY, name);
  window.dispatchEvent(new Event(NAME_CHANGED));
}

/**
 * Watches the stored name, including changes made in another tab.
 */
export function subscribeToPlayerName(onChange: () => void): () => void {
  window.addEventListener(NAME_CHANGED, onChange);
  window.addEventListener("storage", onChange);

  return () => {
    window.removeEventListener(NAME_CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
