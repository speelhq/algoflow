// The `test` every end-to-end spec uses: it fails a test on any uncaught error in the page, which
// unmounts the page and would otherwise surface only as a missing element, with its own message.
import { expect, test as base, type Page } from "@playwright/test";

export const test = base.extend<{ pageErrors: void }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Waits until the chart is laid out in its loaded fonts. The chart measures its text again just
 * after `document.fonts.ready` resolves, and its chart nodes move then, so a test that reads where
 * one stands waits for the frame that follows.
 */
export async function chartSettled(page: Page): Promise<void> {
  // The chart's text is what loads the fonts: before it is drawn, `ready` has nothing to wait for.
  await page.locator("[data-chart-node]").first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

export { expect };
