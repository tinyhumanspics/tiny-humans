import type { Page } from "@playwright/test";

/**
 * Waits until React has hydrated the box. WebKit lets a test type into a server-rendered box right after the page
 * loads; hydration then puts the box back to its empty state (CI, Nov 14: a due date and a unit number lost this way).
 * Also waits until the hidden copy the server streamed (div id "S:0") is gone: on a slow machine it sits in the page
 * for a moment next to the real one, and a box by its id is found twice (CI, Dec 25). Families never see that copy.
 */
export async function hydrated(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return Boolean(el && !document.querySelector('div[hidden][id^="S:"]') && Object.keys(el).some((key) => key.startsWith("__reactProps$")));
  }, selector);
}
