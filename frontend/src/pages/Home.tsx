import { useEffect, useState } from "react";
import { getReady, type ReadyStatus } from "../api/client";

export default function Home() {
  const [status, setStatus] = useState<ReadyStatus | "loading" | "unreachable">("loading");

  useEffect(() => {
    getReady()
      .then(setStatus)
      .catch(() => setStatus("unreachable"));
  }, []);

  const label =
    status === "loading"
      ? "Memeriksa…"
      : status === "unreachable"
        ? "API tidak dapat dihubungi"
        : status.status === "ok"
          ? "API dan database siap"
          : `Database belum siap (${status.mongo})`;

  return (
    <section>
      <h2>Status sistem</h2>
      <p>{label}</p>
    </section>
  );
}
