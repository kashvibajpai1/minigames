"use client";

/**
 * Takes the booth code and, if it is right, reloads into the arcade.
 *
 * The code never reaches this component's state in a form worth protecting: it is typed, posted, and
 * the server decides. On success the page is navigated with a full reload rather than a client side
 * push, because the cookie the server just set has to be present on the next request for middleware
 * to let it through, and only a real navigation guarantees that.
 */

import { useState } from "react";

export function GateForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const code = new FormData(event.currentTarget).get("code");

    const response = await fetch("/api/gate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => null);

    if (response?.ok) {
      window.location.href = "/";
      return;
    }

    setBusy(false);
    setError("That code is not right. Ask at the stand.");
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label htmlFor="booth-code" className="block font-display text-[0.6rem] text-cyan">
        Booth code
      </label>
      <input
        id="booth-code"
        name="code"
        type="password"
        autoComplete="off"
        autoFocus
        className="field w-full"
      />
      <button type="submit" className="btn btn-primary w-full" disabled={busy}>
        {busy ? "Checking..." : "Enter the arcade"}
      </button>

      {error ? (
        <p role="alert" className="text-xs text-magenta-soft">
          {error}
        </p>
      ) : null}
    </form>
  );
}
