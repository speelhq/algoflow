// Where a chart node settles. The chart is laid out again once a font it draws has loaded
// (`src/ui/chart/measure.ts`), which can move its chart nodes by a few px, so a test that points
// at a chart node reads its box once the fonts have loaded and the box stays put.
import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures";

type Box = { x: number; y: number; width: number; height: number };

/** The box of `locator` once the fonts have loaded and two reads 100 ms apart agree. */
export async function settledBox(page: Page, locator: Locator): Promise<Box> {
  await locator.waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  let last: string | undefined;
  await expect
    .poll(
      async () => {
        const box = JSON.stringify(await locator.boundingBox());
        const settled = box === last;
        last = box;
        return settled;
      },
      { intervals: [100] },
    )
    .toBe(true);
  const box = await locator.boundingBox();
  if (!box) throw new Error("not drawn");
  return box;
}
