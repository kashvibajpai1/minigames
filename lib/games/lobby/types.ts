/**
 * What the arcade room needs from the page that hosts it.
 *
 * The room is the only scene in the project that navigates rather than scores, so it takes its own
 * init data instead of the shared `SceneInitData`. It never touches the router itself, for the same
 * reason no scene touches the scores API: the component that owns the Phaser instance is the only
 * thing that should know what a route is.
 */

export type LobbyInitData = {
  onEnter: (route: string) => void;
};
