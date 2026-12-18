/**
 * The one palette every game screen is drawn from.
 *
 * The site around the cabinet owns magenta. If the screens used it too, the thing a player is
 * supposed to be looking at would be the same colour as the furniture around it, so the screens are
 * built on the opposite side of the wheel instead: a cool teal ground with cyan, lime and gold on
 * top of it. The result reads as a lit screen set into a pink machine rather than as more website.
 *
 * The names are what a colour means, not what it looks like. A scene asking for `FOCUS` rather than
 * for gold is what stops the four games drifting into four different visual languages, and it is
 * what makes a retune one edit here rather than four.
 *
 * One rule holds across all four games: colour is never the only thing carrying a meaning. Anything
 * said in colour is also said by a position, a shape or a word, because a booth queue will contain
 * somebody who cannot tell two of these apart.
 */

/**
 * The furniture: the ground a screen is drawn on and the inert things standing on it.
 */
export const SURFACE = {
  /** The canvas ground, a shade cooler than the page so the screen reads as switched on. */
  screen: 0x061016,
  /** Anything the player does not operate: tracks, empty slots, backing bars. */
  inert: 0x0e2430,
  /** The same, one step lighter, for a thing that is inert but currently relevant. */
  inertLit: 0x17394a,
  /** Borders and dividers. */
  edge: 0x1f5165,
  /** Something switched off, spent, or out of play. */
  spent: 0x3d6070,
} as const;

/**
 * What a colour means. Every game uses these for the same job, which is the point of them.
 */
export const MEANING = {
  /** Something the player operates: a control, a live element, the interface itself. */
  interface: 0x35e6ff,
  /** The player, and anything that went right. */
  good: 0x8dff6b,
  /** What is selected, or what the game is asking about right now. */
  focus: 0xffd166,
  /** The machine the player is up against, which is never the player's own colour. */
  rival: 0xa77dff,
  /** Something that went wrong, and nothing else. */
  bad: 0xff4d6d,
} as const;

/**
 * Five identity colours for things that are told apart only by which one they are.
 *
 * These are chosen to sit as far apart from one another as the palette allows, because unlike
 * everything above they carry no meaning beyond being distinguishable.
 */
export const IDENTITY = {
  amber: 0xffb03a,
  rose: 0xff5d8f,
  teal: 0x2ee6c0,
  violet: 0xa77dff,
  lime: 0x9cff57,
} as const;

/**
 * Text colours, as the CSS strings Phaser's text objects want rather than as numbers.
 */
export const TEXT = {
  ink: "#eaf6ff",
  muted: "#9fc6d4",
  focus: "#ffd166",
  good: "#8dff6b",
  bad: "#ff8098",
} as const;

/**
 * The wash drawn over a screen behind a rules card, a countdown, or a result.
 *
 * It is the ground colour rather than black, so an overlay dims the game without the screen looking
 * like it switched off mid round.
 */
export const OVERLAY = 0x061016;
