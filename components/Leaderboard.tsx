"use client";

/**
 * The booth leaderboard: one board for the whole arcade, kept current while it is open.
 *
 * It is one board rather than four because every game now reports a mark out of a thousand. When the
 * numbers were each game's own units, four boards were the only honest presentation; now that they
 * are comparable, splitting one ranking into four would just hide who is actually winning.
 *
 * It is handed its first entries as a prop rather than fetching them, so a laptop on a slow venue
 * network shows real scores in the first paint and a page nobody interacts with issues no request at
 * all. Everything after that goes through one `refresh`, which is the only thing in here that
 * produces displayed state.
 */

import { useCallback, useEffect, useState } from "react";
import { GAMES } from "@/lib/games/registry.ts";
import type { ScoreEntry } from "@/lib/scores/types.ts";

// the board polls, move to pub/sub only if a stale board is ever actually noticed
const REFRESH_MS = 5000;

const TITLES = new Map(GAMES.map((game) => [game.id, game.title]));

export function Leaderboard({ initial }: { initial: readonly ScoreEntry[] }) {
  const [entries, setEntries] = useState(initial);

  /**
   * Replaces the displayed board with whatever the endpoint currently reports.
   *
   * A failed refresh is deliberately swallowed. The board on screen is the last thing known to be
   * true, and a booth screen showing a slightly old leaderboard is better than one showing an error
   * because a laptop's wifi dropped a single request.
   */
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/scores");
      if (!response.ok) return;

      const { entries: fresh } = (await response.json()) as { entries: ScoreEntry[] };
      setEntries(fresh);
    } catch {
      // keep the last good board
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return (
    <section aria-labelledby="scores-heading">
      <header className="mb-8 text-center">
        <h2 id="scores-heading" className="font-display text-xl text-cyan neon-cyan sm:text-2xl">
          HIGH SCORES
        </h2>
        <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted">
          {/* the board polls, and saying so is cheaper than a person wondering whether it is stuck */}
          <span aria-hidden="true" className="block h-2 w-2 bg-lime" />
          Live, every game scored out of 1000
          <button
            type="button"
            onClick={() => void refresh()}
            className="ml-2 border-2 border-line px-2 py-1 font-display text-[0.55rem] text-muted hover:border-cyan hover:text-cyan"
          >
            Refresh
          </button>
        </p>
      </header>

      <div className="panel mx-auto max-w-2xl">
        <h3 className="panel-title text-magenta">
          <span>THE ARCADE</span>
          <span className="text-muted">TOP {entries.length}</span>
        </h3>

        {entries.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">
            Nobody has played yet. Be first.
          </p>
        ) : (
          <ol className="divide-y-2 divide-line/60">
            {entries.map((entry, index) => (
              <li key={entry.id} className="flex items-center gap-4 px-5 py-3 text-sm">
                <span
                  className={`w-8 font-display text-[0.65rem] ${
                    index === 0 ? "text-gold" : "text-muted"
                  }`}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="flex-1 truncate text-ink">{entry.name}</span>
                <span className="hidden text-xs text-muted sm:block">
                  {TITLES.get(entry.gameId) ?? entry.gameId}
                </span>
                <span className="w-16 text-right font-display text-[0.7rem] text-lime">
                  {entry.score}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
