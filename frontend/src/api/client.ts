// Relative base by default so the same build works locally and on any host.
const BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

export interface ReadyStatus {
  status: "ok" | "error";
  mongo: string;
}

async function getJson<T>(path: string): Promise<T> {
  const resp = await fetch(`${BASE}${path}`);
  if (!resp.ok && resp.status !== 503) throw new Error(`HTTP ${resp.status}`);
  return (await resp.json()) as T;
}

export const getReady = () => getJson<ReadyStatus>("/health/ready");
