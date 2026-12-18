/**
 * Opens the booth gate for a browser that presents the right code.
 *
 * The cookie stores the code itself rather than a token derived from it. That is deliberate for this
 * scale: there is no user to identify, the only claim being made is "this browser knows the code", and
 * a signed token would be ceremony around a value that is already the secret. It is `httpOnly` so page
 * scripts cannot read it back, which is the one property actually worth having.
 */

import { cookies } from "next/headers";
import { badRequest, json } from "@/lib/http/respond.ts";
import { BOOTH_COOKIE } from "@/middleware.ts";

export async function POST(request: Request) {
  const expected = process.env.BOOTH_CODE;
  if (!expected) return badRequest("No booth code is configured on this deployment.");

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";

  if (code !== expected) return badRequest("That code is not right.");

  /*
    No `maxAge` and no `expires`, which makes this a session cookie: the browser forgets it when it
    closes. That is the whole point. A booth laptop is handed to strangers all day, and a code
    remembered for a fortnight means the first person to type it has opened the site for everyone who
    picks the laptop up afterwards, including after the booth has packed up.
  */
  (await cookies()).set(BOOTH_COOKIE, expected, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });

  return json({ ok: true });
}
