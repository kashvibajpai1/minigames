"use client";

/**
 * The arcade room on the index page, and the only thing that turns a machine into a navigation.
 *
 * This mirrors `GameCanvas`: Phaser and the scene are loaded with dynamic imports inside an effect,
 * so nothing Phaser touches runs while the page is rendered on the server. The scene reports a route
 * and this component pushes it, which keeps the router out of the scene entirely.
 */

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { LobbyInitData } from "@/lib/games/lobby/types.ts";

export function Lobby() {
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let instance: import("phaser").Game | undefined;
    let cancelled = false;

    const start = async () => {
      const [{ createGame }, sceneModule] = await Promise.all([
        import("@/lib/phaser/createGame.ts"),
        import("@/lib/games/lobby/scene.ts"),
      ]);

      // the effect can be torn down mid-import, in which case there is nothing to attach to
      if (cancelled) return;

      instance = createGame<LobbyInitData>(container, sceneModule, {
        onEnter: (route) => router.push(route),
      });
    };

    void start();

    /*
      Phaser listens for keys on the window and swallows the ones it uses, so with the room on the
      page the letters W, A, S and D never reached the name field and walked the phoenix instead.

      Turning the whole keyboard manager off while a field has focus fixes both halves at once: the
      keystroke reaches the input because nothing calls `preventDefault` on it, and she stays still
      because no key is seen as held. This belongs here rather than in the scene, because knowing
      that a text field exists is exactly the kind of thing a scene should never know.
    */
    const typing = (event: FocusEvent) =>
      event.target instanceof HTMLElement &&
      (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA");

    const setKeyboard = (enabled: boolean) => {
      const keyboard = instance?.input?.keyboard;
      if (keyboard) keyboard.enabled = enabled;
    };

    const onFocusIn = (event: FocusEvent) => {
      if (typing(event)) setKeyboard(false);
    };
    const onFocusOut = (event: FocusEvent) => {
      if (typing(event)) setKeyboard(true);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);

    return () => {
      cancelled = true;
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      instance?.destroy(true);
    };
  }, [router]);

  return <div ref={containerRef} />;
}
