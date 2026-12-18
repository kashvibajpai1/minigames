"use client";

/**
 * The only component in the project that owns a Phaser game.
 *
 * Phaser and every scene are loaded with dynamic imports inside an effect, so nothing Phaser
 * touches ever runs while the page is being rendered on the server. That is why no game page needs
 * `next/dynamic` or `ssr: false` anywhere. This component is also the only thing that knows the
 * scores API exists, which keeps scenes free of networking.
 */

import { useEffect, useRef, useState } from "react";
import { findGame } from "@/lib/games/registry.ts";
import type { GameResult } from "@/lib/games/types.ts";
import { readPlayerName } from "@/lib/player/name.ts";

/**
 * Posts a finished round under whichever name this laptop is currently playing as.
 *
 * The name is read at submission time rather than when the component mounts, so a player who sets
 * one after starting a round still gets credited for it.
 *
 * The outcome is returned rather than swallowed. This used to be fire and forget, and the end screen
 * said the score had been posted whatever happened, so a run rejected by the gate or by a laptop's
 * wifi looked exactly like a run that landed on the board. A player has no way to tell those apart
 * and no reason to suspect the difference, so the screen has to say which one it was.
 */
async function submitResult(result: GameResult): Promise<string | null> {
  try {
    const response = await fetch("/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...result, name: readPlayerName() }),
    });

    if (response.status === 401) return "Not saved: this browser needs the booth code again.";
    if (!response.ok) return "Not saved: the board refused this score.";

    return null;
  } catch {
    return "Not saved: no connection to the board.";
  }
}

export function GameCanvas({ gameId }: { gameId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [lastResult, setLastResult] = useState<GameResult | null>(null);
  const [postError, setPostError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const game = findGame(gameId);
    if (!container || !game) return;

    let instance: import("phaser").Game | undefined;
    let cancelled = false;

    const start = async () => {
      const [{ createGame }, sceneModule] = await Promise.all([
        import("@/lib/phaser/createGame.ts"),
        game.loadScene(),
      ]);

      // the effect can be torn down mid-import, in which case there is nothing to attach to
      if (cancelled) return;

      instance = createGame(container, sceneModule, {
        onFinish: (result) => {
          setLastResult(result);
          void submitResult(result).then(setPostError);
        },
      });
    };

    void start();

    return () => {
      cancelled = true;
      instance?.destroy(true);
    };
  }, [gameId]);

  return (
    <div className="relative">
      <div ref={containerRef} />
      {lastResult ? (
        // laid over the foot of the screen, because the screen opening is exactly the canvas and a
        // banner below it would be cropped. announced too, since the canvas says nothing on its own
        <p
          role="status"
          className={`absolute inset-x-0 bottom-0 border-t-2 bg-void/90 px-4 py-3 text-center font-display text-[0.6rem] ${
            postError ? "border-magenta text-magenta-soft" : "border-lime text-lime"
          }`}
        >
          Round over. Score {lastResult.score} / 1000.{" "}
          {postError ?? "Saved to the board."}
        </p>
      ) : null}
    </div>
  );
}
