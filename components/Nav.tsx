/**
 * The navigation bar, built from the game registry so a new game appears here automatically.
 *
 * It sits where a person expects a navigation bar to sit, with the wordmark on the left going home
 * and the machines listed on the right, because a booth visitor gets one look at this and their
 * habits from every other website are the only instruction they have.
 */

import Link from "next/link";
import { GAMES } from "@/lib/games/registry.ts";

export function Nav() {
  return (
    <nav className="sticky top-0 z-50 border-b-2 border-line bg-void/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
        <Link
          href="/"
          className="font-display text-sm text-magenta neon hover:text-magenta-soft"
        >
          WIT ARCADE
        </Link>

        <ul className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2">
          {GAMES.map((game) => (
            <li key={game.id}>
              <Link
                href={game.route}
                className="font-display text-[0.6rem] tracking-widest text-muted hover:text-cyan"
              >
                {game.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
