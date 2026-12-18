/**
 * "See what they see" (owner, Dec 17) opens in a new tab: the card leaves its cover and note there (not saved yet before
 * delivery), so the preview shows what the family would get. Only on the owner's own browser, for an hour.
 */
const KEY = "th-gallery-preview";
const HOUR_MS = 3_600_000;

export interface PreviewDraft {
  reference: string;
  cover: string | null;
  note: string;
  at: number;
}

export function saveDraft(draft: PreviewDraft): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // private mode: the preview shows what's saved
  }
}

export function readDraft(reference: string, now = Date.now()): PreviewDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as PreviewDraft | null;
    return d?.reference === reference && now - d.at < HOUR_MS ? d : null;
  } catch {
    return null;
  }
}
