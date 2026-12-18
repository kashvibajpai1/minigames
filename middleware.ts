/**
 * The booth gate: nothing is reachable without the code we hand out at the stand.
 *
 * The site is a public URL with a public scores endpoint, so without this anybody who finds it can
 * fill the leaderboard from anywhere. A single shared code is the smallest thing that fixes that, and
 * it is the right size for the problem: this guards a welcome week booth, not an account.
 *
 * It runs in middleware rather than in each page because a check that has to be remembered in every
 * new route is a check that will eventually be forgotten in one. Here, a new page is protected by
 * existing.
 *
 * What it is not: authentication. There is no user, the cookie is the code itself, and anyone who has
 * the code is us. When this outgrows a booth, Clerk replaces the whole file.
 */

import { NextResponse, type NextRequest } from "next/server";

export const BOOTH_COOKIE = "booth";

/** The gate itself, and the endpoint that opens it, are the only things reachable without the code. */
const OPEN_PATHS = ["/gate", "/api/gate"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (OPEN_PATHS.some((path) => pathname.startsWith(path))) return NextResponse.next();

  const expected = process.env.BOOTH_CODE;

  /*
    With no code set, development runs open and production does not.

    That asymmetry is the point. A developer with no env file should be able to clone this and play,
    and a deployment that is missing its code should fail closed and be obvious, rather than quietly
    serving the whole booth to the internet because somebody forgot a setting. The gate is still
    reachable in that state, so what you get is a page that refuses every code, which is a loud
    enough symptom to notice on the first visit.
  */
  if (!expected) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();

    return refuse(request);
  }

  if (request.cookies.get(BOOTH_COOKIE)?.value === expected) return NextResponse.next();

  return refuse(request);
}

/**
 * Turns an ungated request away, as a redirect for a page and as a refusal for the API.
 *
 * The distinction matters for the scores endpoint specifically. Redirecting a `POST /api/scores` to
 * the gate answers with a page of HTML and a success status, which a script would read as the score
 * having been accepted. A 401 says what actually happened, and it is what stops anybody who finds the
 * URL from posting to the leaderboard from outside the booth.
 */
function refuse(request: NextRequest): NextResponse {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "This arcade is closed. A booth code is required." }, { status: 401 });
  }

  const gate = request.nextUrl.clone();
  gate.pathname = "/gate";
  gate.search = "";

  return NextResponse.redirect(gate);
}

/**
 * Everything except Next's own asset routes, so the gate page can still load its stylesheet.
 */
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|assets).*)"],
};
