import { useEffect, useState } from "react";

import { getReady } from "../api/client";

export default function ApiStatus() {
  const [state, setState] = useState<"loading" | "ok" | "down">("loading");

  useEffect(() => {
    let active = true;
    getReady()
      .then((ready) => {
        if (active) setState(ready.status === "ok" ? "ok" : "down");
      })
      .catch(() => {
        if (active) setState("down");
      });
    return () => {
      active = false;
    };
  }, []);

  const label =
    state === "loading"
      ? "Memeriksa API"
      : state === "ok"
        ? "API dan database siap"
        : "API belum terhubung";

  return (
    <span className={`api-status api-${state}`} title={label}>
      <span className="api-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
