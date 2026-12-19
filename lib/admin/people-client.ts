import type { PersonSummary } from "./people";

/** Settings → People (owner, Dec 18), in the browser. `link`: the new link, once, to copy and text. */
export interface PeopleList {
  ready: boolean;
  people: PersonSummary[];
  link?: { id: string; url: string; emailed: boolean };
}
export type { PersonSummary };

async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong. Try again.");
  return data as T;
}

export const listPeople = async (): Promise<PeopleList> => json(await fetch("/api/admin/people", { cache: "no-store" }));

export const changePeople = async (body: { action: "add"; name: string; email: string } | { action: "link" | "remove"; id: string }): Promise<PeopleList> =>
  json(await fetch("/api/admin/people", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
