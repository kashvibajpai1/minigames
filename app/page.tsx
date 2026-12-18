import { Leaderboard } from "@/components/Leaderboard.tsx";
import { Lobby } from "@/components/Lobby.tsx";
import { NameForm } from "@/components/NameForm.tsx";
import { scoreService } from "@/lib/scores/instance.ts";

// how many entries the board shows, which is a booth screen's worth rather than a limit
const TOP_N = 10;

/**
 * Rendered per request rather than prerendered, because the leaderboard is live data.
 *
 * Without this Next builds this page once and bakes whichever scores existed at build time into the
 * HTML, so the booth would show a frozen board. It also means the build no longer needs to reach
 * the database at all, which is what a deployment pipeline with no cluster access wants.
 */
export const dynamic = "force-dynamic";

/**
 * The arcade floor, which is the hero, the walkable room, the player's name, and the high scores.
 *
 * The order is the order a visitor needs them in: what this is, how to set their name, the room they
 * play from, and only then the board. Reading the leaderboard on the server rather than fetching our
 * own API avoids a round trip that would only ever call the same code, and it is what lets the board
 * arrive populated on a laptop sitting on a slow venue network.
 */
export default async function Home() {
  const entries = await scoreService.overall(TOP_N);

  return (
    <main className="mx-auto max-w-6xl px-4 pb-20">
      <section className="py-16 text-center sm:py-24">
        <p className="eyebrow">✦ NTU WOMEN IN TECH ✦ WELCOME WEEK ✦</p>

        <h1 className="mt-6 font-display text-3xl leading-tight text-magenta neon sm:text-5xl">
          WIT ARCADE
        </h1>

        <p className="mx-auto mt-6 max-w-xl text-sm text-muted sm:text-base">
          Four machines, one high score table. Walk the floor, pick a cabinet, and see how you
          measure up against everyone else at the booth.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <a href="#arcade" className="btn btn-primary">
            ▶ Play now
          </a>
          <a href="#scores" className="btn btn-ghost">
            High scores
          </a>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-3">
        <section id="arcade" className="panel panel-lit lg:col-span-2">
          <h2 className="panel-title text-magenta">
            <span>ARCADE FLOOR</span>
            <span className="text-cyan">1 PLAYER</span>
          </h2>

          <div className="bg-black/60 p-3 sm:p-4">
            <div className="cabinet">
              <Lobby />
            </div>
          </div>

          <p className="border-t-2 border-line px-5 py-4 text-center text-xs text-muted">
            Walk with the arrow keys or WASD. Stand at a machine and press{" "}
            <kbd className="border-2 border-line bg-void px-2 py-1 font-display text-[0.6rem] text-cyan">
              X
            </kbd>{" "}
            to play it. Clicking a machine works too.
          </p>
        </section>

        <div className="flex flex-col gap-8">
          <section className="panel">
            <h2 className="panel-title text-cyan">
              <span>PLAYER CARD</span>
              <span className="text-muted">P1</span>
            </h2>
            <div className="p-5">
              <NameForm />
            </div>
          </section>

          <section className="panel">
            <h2 className="panel-title text-gold">
              <span>HOW IT WORKS</span>
            </h2>
            <ol className="space-y-3 p-5 text-sm text-muted">
              <li>
                <span className="font-display text-[0.6rem] text-magenta">01</span> Set your name so
                the board knows who you are.
              </li>
              <li>
                <span className="font-display text-[0.6rem] text-magenta">02</span> Walk up to a
                machine and play a round.
              </li>
              <li>
                <span className="font-display text-[0.6rem] text-magenta">03</span> Your score posts
                itself. Play another.
              </li>
            </ol>
          </section>
        </div>
      </div>

      <div id="scores" className="mt-16 scroll-mt-24">
        <Leaderboard initial={entries} />
      </div>
    </main>
  );
}
