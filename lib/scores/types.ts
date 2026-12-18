/**
 * The data types used by the scores feature.
 *
 * A submission is what arrives from a browser and is therefore untrusted until the service has
 * validated it. An entry is what we have accepted and stored, and it carries the two fields the
 * server owns rather than the client: the identifier and the time it was recorded.
 */

export type ScoreSubmission = {
  gameId: string;
  name: string;
  score: number;
  stats?: Record<string, number>;
};

export type ScoreEntry = ScoreSubmission & {
  id: string;
  createdAt: string;
};
