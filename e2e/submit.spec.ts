// Solving a problem: open FizzBuzz from the list, load the solution from storage, run it, drag the
// position bar to the end, submit, see Accepted, open the Python tab, and reach the next
// problem. Also Wrong Answer, an error, and `Watch this case`.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getChallengePlan } from "../src/challenges/plans";
import { createStoredProgram, seedProgram, seedProgress, readSolution } from "./seed";

/** Drags the position bar's thumb past its right end. */
async function dragToEnd(page: Page): Promise<void> {
  const bar = page.getByTestId("position");
  const thumb = bar.getByRole("slider");
  const thumbBox = await thumb.boundingBox();
  const barBox = await bar.boundingBox();
  if (!thumbBox || !barBox) throw new Error("the position bar is not drawn");
  await page.mouse.move(thumbBox.x + thumbBox.width / 2, thumbBox.y + thumbBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(barBox.x + barBox.width + 40, thumbBox.y + thumbBox.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
}

/** FizzBuzz's solution with the range starting at 0: the first line printed is `FizzBuzz`. */
function fromZero(): Record<string, unknown> {
  const program = readSolution("fizzbuzz");
  const [loop] = program.main as Array<{ values: { args: unknown[] } }>;
  if (!loop) throw new Error("FizzBuzz has no loop");
  loop.values.args[0] = { id: "fzb-one0-001", type: "num", value: 0, float: false, raw: "0" };
  return program;
}

test("FizzBuzz from the list to Accepted, Python, and the next problem", async ({ page }) => {
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/");
  await page.getByTestId("problem-row-fizzbuzz").click();
  await expect(page).toHaveTitle("FizzBuzz — AlgoFlow");
  await expect(page.getByTestId("chart")).toContainText("i % 15 == 0");

  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("position")).toBeVisible();
  await dragToEnd(page);
  const text = (await page.getByTestId("position-text").textContent()) ?? "";
  const total = /of (\d+)/.exec(text)?.[1];
  await expect(page.getByTestId("position-text")).toHaveText(`step ${total} of ${total}`);
  await expect(page.getByTestId("narration")).toHaveText(`Finished in ${total} steps`);
  // While running Submit is disabled.
  await expect(page.getByRole("button", { name: "Submit" })).toBeDisabled();

  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Accepted");
  const chips = page.getByTestId("case-chips").locator("[data-chip]");
  await expect(chips).toHaveText(["n ← 15", "n ← 1", "n ← 3"]);
  await expect(chips.getByRole("img", { name: "Passed" })).toHaveCount(3);
  // The run of n ← 15 visits 85 chart nodes, the steps its position bar shows.
  await expect(page.getByTestId("steps")).toHaveText("Steps 85 (first case)");
  await expect(page.getByTestId("submission")).toContainText("What you used");
  await expect(page.getByTestId("output-row")).toHaveCount(0);

  await page.getByRole("button", { name: "See your program as Python" }).click();
  await expect(page.getByTestId("tab-python")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("python-line").nth(1)).toHaveText("2for i in range(1, n + 1):");

  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Next problem →" }).click();
  await expect(page).toHaveURL(/#\/p\/countdown$/);
  await expect(page).toHaveTitle("Countdown — AlgoFlow");
  const progress = await page.evaluate(() => localStorage.getItem("algoflow:progress"));
  expect(JSON.parse(progress ?? "{}")).toMatchObject({ fizzbuzz: { status: "solved" } });
});

test("Wrong Answer shows the rows only, and Watch opens at the first difference", async ({
  page,
}) => {
  await seedProgress(page, {});
  await seedProgram(page, "fizzbuzz", fromZero());
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Wrong Answer");
  await expect(page.getByTestId("submission")).toContainText("0 of 3 cases passed");
  await expect(page.getByTestId("case-chips").getByRole("button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const first = page.getByTestId("output-row").first();
  await expect(first).toHaveAttribute("data-differs", "true");
  await expect(first).toHaveText("FizzBuzz1");
  await expect(page.locator("[data-current]")).toHaveCount(0);

  await page
    .getByTestId("case-chips")
    .getByRole("button", { name: "Failed n ← 1", exact: true })
    .click();
  await expect(page.getByTestId("output-row")).toHaveText(["FizzBuzz1", "1"]);

  await page.getByRole("button", { name: "Watch this case" }).click();
  await expect(page.getByTestId("case-selector")).toContainText("n ← 1");
  await expect(page.getByTestId("narration")).toHaveText("This printed line 1");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByTestId("submission")).toHaveCount(0);
  await expect(page.getByTestId("output-row").first()).toHaveText("FizzBuzz1");
});

test("a test that ends in an error shows its message in place of Output", async ({ page }) => {
  const createNum = (id: string, value: number) => ({
    id,
    type: "num",
    value,
    float: false,
    raw: `${value}`,
  });
  const divide = {
    id: "div-asgn-001",
    type: "assign",
    target: { id: "sub-tgt-0001", type: "var", name: "x" },
    value: {
      id: "div-binp-001",
      type: "binop",
      op: "/",
      left: createNum("div-left-001", 1),
      right: createNum("div-zero-001", 0),
    },
  };
  await seedProgress(page, {});
  await seedProgram(page, "fizzbuzz", createStoredProgram([divide]));
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("result-error")).toContainText("Cannot divide by zero");
  await expect(page.getByTestId("output-row")).toHaveCount(0);
});

test("a submission is recorded as attempted, and solved only when accepted", async ({ page }) => {
  await seedProgress(page, {});
  await seedProgram(page, "fizzbuzz", fromZero());
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Wrong Answer");
  const progress = await page.evaluate(() => localStorage.getItem("algoflow:progress"));
  expect(JSON.parse(progress ?? "{}")).toEqual({
    fizzbuzz: { status: "attempted", hints: 0, solution: false },
  });
});

test("after a plan's last problem, Accepted says Plan complete", async ({ page }) => {
  const { problems } = getChallengePlan("hello");
  const last = problems.at(-1);
  if (last === undefined) throw new Error("the plan is empty");
  const solved = { status: "solved", hints: 0, solution: false };
  await seedProgress(page, Object.fromEntries(problems.slice(0, -1).map((id) => [id, solved])));
  await seedProgram(page, last, readSolution(last));
  await page.goto(`/#/p/${last}`);
  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Accepted");
  await expect(page.getByTestId("submission")).toContainText("Plan complete");
  await page.getByRole("link", { name: "Back to Problems" }).click();
  await expect(page.getByTestId("problems")).toBeVisible();
});
