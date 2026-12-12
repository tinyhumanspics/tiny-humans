import "server-only";
import { log } from "@/lib/log";
import { getGraphToken } from "./auth";

// Local development only: scripts/local-db/fake-graph.mjs (ignored on Vercel).
const GRAPH = (!process.env.VERCEL && process.env.MICROSOFT_GRAPH_BASE_URL) || "https://graph.microsoft.com/v1.0";

export class GraphError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, code: string | undefined, message: string) {
    super(message);
    this.name = "GraphError";
    this.status = status;
    this.code = code;
  }
}

const parse = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return {};
  }
};

/**
 * Authenticated Microsoft Graph request (server only). Retries once on throttling. `timeoutsMs` (reads only): how long
 * each try may take; a try that hangs, can't connect or gets a 5xx is followed by the next one.
 */
export async function graphFetch<T = unknown>(path: string, init: RequestInit & { scope?: string; timeoutsMs?: readonly number[] } = {}): Promise<T> {
  const { scope = "graph", timeoutsMs, ...req } = init;
  const url = /^https?:\/\//.test(path) ? path : `${GRAPH}${path}`;
  const tries = timeoutsMs?.length ?? 2;
  for (let attempt = 0; attempt < tries; attempt++) {
    const again = Boolean(timeoutsMs) && attempt < tries - 1;
    const token = await getGraphToken();
    let res: Response;
    let body = "";
    try {
      res = await fetch(url, {
        ...req,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(req.headers ?? {}) },
        cache: "no-store",
        ...(timeoutsMs ? { signal: AbortSignal.timeout(timeoutsMs[attempt]) } : {}),
      });
      body = await res.text();
    } catch (err) {
      const timedOut = (err as Error)?.name === "TimeoutError";
      log.error(scope, timedOut ? "Microsoft Graph took too long" : "Could not reach Microsoft Graph", { error: err as Error, path: path.split("?")[0], attempt });
      if (again) continue;
      throw new GraphError(0, timedOut ? "Timeout" : "NetworkError", "Could not reach Microsoft Graph");
    }
    if (res.status === 429 && attempt === 0) {
      const wait = Math.min(5, Number(res.headers.get("retry-after") ?? 2)) * 1000;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (res.status === 202 || res.status === 204) return undefined as T;
    const data = parse(body);
    if (!res.ok) {
      const err = (data as { error?: { code?: string; message?: string } }).error;
      log.error(scope, "Graph request failed", { status: res.status, code: err?.code, path: path.split("?")[0], attempt });
      if (again && res.status >= 500) continue;
      throw new GraphError(res.status, err?.code, err?.message ?? `Graph request failed (${res.status})`);
    }
    return data as T;
  }
  throw new GraphError(429, "TooManyRequests", "Graph throttled the request");
}
