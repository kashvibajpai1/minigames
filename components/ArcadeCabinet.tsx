/**
 * The machine every game is played inside, which is the whole page on a game route.
 *
 * The cabinet is one piece of pixel art with a blank marquee and a screen opening, and everything the
 * page needs to say is set into those two places rather than stacked around the outside: the game's
 * name, what it is, and the way back all live on the marquee, and the canvas lives in the screen.
 * That is why a game page is five lines and why the four games cannot drift apart.
 *
 * Where those two areas sit is expressed in `globals.css` as percentages measured off the art, so a
 * differently cropped cabinet is a few numbers to retune and no code to change. Everything set into
 * the art is sized in container units, which means it scales with the machine and can never spill off
 * it, however wide the page is.
 */

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export function ArcadeCabinet({
  title,
  blurb,
  children,
}: {
  title: string;
  blurb: string;
  children: ReactNode;
}) {
  return (
    // the machine is as wide as the page allows, because the screen is a fixed share of it and the
    // screen is the only part anybody looks at. one number here sizes both together
    <section className="mx-auto w-full max-w-[1400px] px-4 pt-2">
      <div className="machine">
        <Image
          src="/assets/cabinet.png"
          alt=""
          fill
          priority
          quality={100}
          sizes="(max-width: 1400px) 100vw, 1400px"
          className="machine-art"
        />

        <div className="machine-marquee">
          <Link href="/" className="btn btn-ghost">
            ◀ Arcade
          </Link>

          <h1 className="font-display text-magenta neon">{title}</h1>
          <p className="text-muted">{blurb}</p>
        </div>

        <div className="machine-screen">{children}</div>
      </div>
    </section>
  );
}
