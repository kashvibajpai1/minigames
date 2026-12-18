/**
 * Small helpers that keep route handlers down to parsing, delegating, and responding.
 *
 * None of these know anything about scores or games. They exist so that no handler has to repeat
 * the ceremony of building a JSON response or of parsing a body that might not be JSON at all.
 */

/**
 * Builds a JSON response with the given status code.
 */
export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * Builds the standard shape we return when a request was the caller's fault.
 */
export function badRequest(message: string): Response {
  return json({ error: message }, 400);
}

/**
 * Reads a request body as JSON, returning undefined instead of throwing when it is not JSON.
 *
 * Returning undefined rather than throwing lets a handler treat a malformed body the same way it
 * treats a body that parsed but failed validation, which is what keeps the handlers short.
 */
export async function readJson(request: Request): Promise<unknown | undefined> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}
