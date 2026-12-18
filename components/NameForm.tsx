"use client";

/**
 * Captures the name a player's scores are posted under, and keeps it on this laptop.
 *
 * There is no account and no session, because nothing on the server needs to know who is playing.
 * The name only has to ride along on a request the browser is already making, so it lives in one
 * `localStorage` key that `GameCanvas` reads when a round ends.
 *
 * The saved name is shown back rather than only stored. Typing into a box that then does nothing
 * visible gives a player no way to know it took, and the cost of guessing wrong is a run that lands
 * on the board as `anon`.
 *
 * The stored name is read through `useSyncExternalStore` rather than copied into state by an effect.
 * `localStorage` genuinely is an external store, this is the hook for reading one, and it also means
 * a name set in one tab shows up in another rather than the two quietly disagreeing.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  readStoredName,
  readStoredNameOnServer,
  subscribeToPlayerName,
  writePlayerName,
} from "@/lib/player/name.ts";

// how long the confirmation stays up, which is long enough to read and short enough not to nag
const SAVED_MS = 2500;
const MAX_NAME_LENGTH = 16;

export function NameForm() {
  const player = useSyncExternalStore(
    subscribeToPlayerName,
    readStoredName,
    readStoredNameOnServer,
  );
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (!justSaved) return;

    const timer = setTimeout(() => setJustSaved(false), SAVED_MS);
    return () => clearTimeout(timer);
  }, [justSaved]);

  /**
   * Stores the trimmed name, ignoring an empty one so a stray submit cannot erase a good name.
   *
   * The length limit is on the input as well as in the score service, because the service rejecting
   * an overlong name shows up as a round that failed to save, and finding that out at the end of a
   * run is far worse than being unable to type a seventeenth character.
   */
  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const typed = new FormData(event.currentTarget).get("player-name");
    const trimmed = typeof typed === "string" ? typed.trim() : "";
    if (trimmed.length === 0) return;

    writePlayerName(trimmed);
    setJustSaved(true);
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <label htmlFor="player-name" className="block font-display text-[0.6rem] text-cyan">
        Your name
      </label>
      {/* keyed on the stored name so it fills in once the browser has been read, and not again */}
      <input
        key={player ?? ""}
        id="player-name"
        name="player-name"
        defaultValue={player ?? ""}
        placeholder="PLAYER 1"
        autoComplete="off"
        maxLength={MAX_NAME_LENGTH}
        className="field w-full"
      />
      <button type="submit" className="btn btn-primary w-full">
        {justSaved ? "✓ Saved" : "Save name"}
      </button>

      <p role="status" className="text-xs text-muted">
        {player ? (
          <>
            Current player: <span className="text-lime">{player}</span>
          </>
        ) : (
          "No name set. Scores will be saved as anon."
        )}
      </p>
    </form>
  );
}
