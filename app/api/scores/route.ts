/**
 * The scores endpoint, kept deliberately thin.
 *
 * Each handler parses its input, hands it to the score service, and turns the answer into a
 * response. Every rule about what counts as a valid submission lives in the service, so these
 * functions stay readable at a glance.
 */

import { badRequest, json, readJson } from "@/lib/http/respond.ts";
import { scoreService } from "@/lib/scores/instance.ts";
import { ScoreValidationError } from "@/lib/scores/service.ts";

/**
 * Answers with one game's entries when a game is named, and with every game's board when none is.
 *
 * The two shapes are the same data at two granularities, which is why they share a route rather
 * than earning a second one. The leaderboard on the index page asks for the second shape, so it
 * makes one request rather than one per game.
 */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const gameId = params.get("gameId");
  const limit = Number(params.get("limit") ?? undefined);

  try {
    if (!gameId) {
      return json({ entries: await scoreService.overall(limit) });
    }

    return json({ entries: await scoreService.top(gameId, limit) });
  } catch (error) {
    return toResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  const body = await readJson(request);

  if (body === undefined) {
    return badRequest("Body must be valid JSON.");
  }

  try {
    const { entry, rank } = await scoreService.submit(body, new Date(), crypto.randomUUID());
    return json({ entry, rank }, 201);
  } catch (error) {
    return toResponse(error);
  }
}

/**
 * Maps a thrown error to a response, distinguishing the caller's fault from ours.
 */
function toResponse(error: unknown): Response {
  if (error instanceof ScoreValidationError) {
    return badRequest(error.message);
  }

  throw error;
}
