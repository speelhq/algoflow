// Playground programs, their page, running one, persistence, Export and Import, and Open in Playground.
import type { Page } from "@playwright/test";
import { cardValues, expect, test } from "./fixtures";
import {
  createList,
  createStoredProgram,
  seedPlayground,
  seedProgram,
  seedProgress,
  readSolution,
} from "./seed";

test.beforeEach(async ({ page }) => {
  await seedProgress(page, {});
});

test("New opens an empty program that keeps its title and is listed", async ({ page }) => {
  await page.goto("/#/play");
  await expect(page.getByTestId("playground")).toContainText("No programs yet");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page).toHaveURL(/#\/play\/play-/);
  await expect(page.getByTestId("program-title")).toHaveValue("Untitled");
  await expect(page.getByRole("link", { name: "← Playground" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit" })).toHaveCount(0);
  await expect(page.getByTestId("tab-problem")).toHaveCount(0);
  await expect(page.getByTestId("tab-result")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("input-chart-node")).toHaveCount(0);
  await page.getByTestId("program-title").fill("Squares");
  await expect(page).toHaveTitle("Squares — AlgoFlow");
  await page.reload();
  await expect(page.getByTestId("program-title")).toHaveValue("Squares");
  await page.getByRole("link", { name: "← Playground" }).click();
  await expect(page.getByTestId("playground-row")).toHaveCount(1);
  await expect(page.getByTestId("playground-row")).toContainText("Squares");
});

test("a Playground program runs to its output, with no case selector and no Expected", async ({
  page,
}) => {
  const id = "play-sayhello0001";
  const say = {
    id: "pgr-prnt-001",
    type: "print",
    args: [{ id: "pgr-text-001", type: "str", value: "hi" }],
  };
  await seedProgram(page, id, { ...createStoredProgram([say]), title: "Say hi" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  await expect(page.getByTestId("output-row")).toHaveText(["hi"]);
  await expect(page.getByTestId("case-selector")).toHaveCount(0);
  await expect(page.getByTestId("result-rows")).not.toContainText("Expected");
});

test("a text's two spaces stay in the narration and in Variables", async ({ page }) => {
  const id = "play-spaces000001";
  const assign = {
    id: "spc-asgn-001",
    type: "assign",
    target: { id: "spc-targ-001", type: "var", name: "s" },
    value: { id: "spc-text-001", type: "str", value: "a  b" },
  };
  const say = {
    id: "spc-prnt-001",
    type: "print",
    args: [{ id: "spc-name-001", type: "var", name: "s" }],
  };
  await seedProgram(page, id, { ...createStoredProgram([assign, say]), title: "Spaces" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  // Back from the end shows the assignment, because the print is the last step.
  await page.keyboard.press("ArrowLeft");
  // A regular expression, because a string would be compared with its spaces collapsed.
  await expect(page.getByTestId("narration")).toHaveText(/^s is now "a {2}b"$/, {
    useInnerText: true,
  });
  await expect(page.getByTestId("variables")).toHaveText(/^s ← "a {2}b"$/, { useInnerText: true });
});

test("each variable is drawn in the view its value chooses", async ({ page }) => {
  const id = "play-views0000001";
  const assign = (name: string, value: object) => ({
    id: `vws-${name.padEnd(4, "0")}-001`,
    type: "assign",
    target: { id: `vws-${name.padEnd(4, "0")}-002`, type: "var", name },
    value,
  });
  const n = assign("n", { id: "vws-num0-001", type: "num", value: 15, float: false, raw: "15" });
  const nums = assign("nums", createList("vwn", [4, 9, 2, 7]));
  const big = assign(
    "big",
    createList(
      "vwb",
      Array.from({ length: 41 }, (_, i) => i * 2),
    ),
  );
  const none = assign("none", createList("vwe", []));
  await seedProgram(page, id, { ...createStoredProgram([n, nums, big, none]), title: "Views" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  const variables = page.getByTestId("variables");
  await expect(variables.locator("[data-variable=n]")).toHaveAttribute("data-view", "inline");
  await expect(variables.locator("[data-variable=n]")).toHaveText("n ← 15");
  await expect(variables.locator("[data-variable=nums]")).toHaveAttribute("data-view", "cards");
  await expect(cardValues(page, "nums")).toHaveText(["4", "9", "2", "7"]);
  await expect(
    variables.locator("[data-variable=nums] [data-testid=card] > :last-child"),
  ).toHaveText(["0", "1", "2", "3"]);
  // An empty list has no card, so its view writes `[]`.
  await expect(variables.locator("[data-variable=none]")).toHaveAttribute("data-view", "cards");
  await expect(variables.locator("[data-variable=none]")).toHaveText("none ← []");
  // Forty-one items pass the cards' forty, so the list is its length and its first and last five.
  await expect(variables.locator("[data-variable=big]")).toHaveAttribute("data-view", "summary");
  await expect(variables.getByTestId("summary-length")).toHaveText("length 41");
  await expect(cardValues(page, "big")).toHaveText([
    "0",
    "2",
    "4",
    "6",
    "8",
    "72",
    "74",
    "76",
    "78",
    "80",
  ]);
  await expect(
    variables.locator("[data-variable=big] [data-testid=card] > :last-child"),
  ).toHaveText(["0", "1", "2", "3", "4", "36", "37", "38", "39", "40"]);
});

test("Delete asks first and then removes the program", async ({ page }) => {
  await page.goto("/#/play");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByTestId("program-title").fill("My loop");
  await page.getByRole("link", { name: "← Playground" }).click();
  // A long fade keeps the closing dialog on screen long enough to read its title.
  await page.addStyleTag({
    content: "[data-slot=dialog-content][data-closed] { animation-duration: 2s !important; }",
  });
  const closing = page.locator("[data-testid=delete-dialog][data-closed]");
  await page.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("delete-dialog")).toContainText("Delete “My loop”?");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(closing).toContainText("Delete “My loop”?");
  await expect(closing).toHaveCount(0);
  await expect(page.getByTestId("playground-row")).toHaveCount(1);
  await page.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  await page.getByTestId("delete-dialog").getByRole("button", { name: "Delete" }).click();
  await expect(closing).toContainText("Delete “My loop”?");
  await expect(page.getByTestId("playground-row")).toHaveCount(0);
});

test("Export writes the program, and Import adds it back and opens it; a bad file adds nothing", async ({
  page,
}) => {
  await page.goto("/#/play");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByTestId("program-title").fill("Squares");
  const exportedFrom = page.url();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("Squares.algoflow.json");
  const text = await (await file.createReadStream()).toArray();
  const exported = Buffer.concat(text).toString("utf8");
  expect(JSON.parse(exported)).toMatchObject({ version: 2, title: "Squares", main: [] });

  await page.getByRole("link", { name: "← Playground" }).click();
  await page.getByTestId("import-file").setInputFiles({
    name: "Squares.algoflow.json",
    mimeType: "application/json",
    buffer: Buffer.from(exported),
  });
  await expect(page).toHaveURL(/#\/play\/play-/);
  expect(page.url()).not.toBe(exportedFrom);
  await expect(page.getByTestId("program-title")).toHaveValue("Squares");
  await page.getByRole("link", { name: "← Playground" }).click();
  await expect(page.getByTestId("playground-row")).toHaveCount(2);
  await page.getByTestId("import-file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{not a program"),
  });
  await expect(page.getByRole("alert")).toContainText("not an AlgoFlow program");
  await expect(page.getByTestId("playground-row")).toHaveCount(2);
});

test("a Playground route the Playground does not list shows the Playground", async ({ page }) => {
  await page.goto("/#/play/play-zzzzzzzzzzzz");
  await expect(page.getByTestId("playground")).toBeVisible();
});

test("Open in Playground carries the inputs as assignments, and its ⋯ holds Help alone", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Open in Playground" }).click();
  await expect(page).toHaveURL(/#\/play\/play-/);
  await expect(page.getByTestId("program-title")).toHaveValue("FizzBuzz");
  await expect(page.getByTestId("chart")).toContainText("n ← 15");

  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Help"]);
});

test("an edit on a problem is saved and restored on reload", async ({ page }) => {
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Add your first block" }).click();
  await page.getByTestId("block-menu").locator('[data-entry="print"]').click();
  await expect(page.getByTestId("chart")).toContainText("print()");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("algoflow:program:fizzbuzz")))
    .toContain('"type":"print"');
  await page.reload();
  await expect(page.getByTestId("chart")).toContainText("print()");
});

test("edits made in two pages of one program are both kept", async ({ context, page }) => {
  const id = "play-twopages0001";
  const say = (n: number) => ({
    id: `two-prnt-00${n}`,
    type: "print",
    args: [{ id: `two-text-00${n}`, type: "str", value: `line ${n}` }],
  });
  await seedProgram(page, id, { ...createStoredProgram([say(1), say(2)]), title: "Two" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  const other = await context.newPage();
  await other.goto(`/#/play/${id}`);
  const remove = async (on: Page, node: string) => {
    await on
      .locator(`[data-block="${node}"][data-part="stmt"]`)
      .click({ position: { x: 8, y: 20 } });
    await on.keyboard.press("Enter");
    await on.keyboard.press("Delete");
    await expect(on.locator(`[data-block="${node}"][data-part="stmt"]`)).toHaveCount(0);
  };
  await remove(page, "two-prnt-001");
  await expect(other.locator('[data-block="two-prnt-001"][data-part="stmt"]')).toHaveCount(0);
  await remove(other, "two-prnt-002");
  await expect(page.locator('[data-block="two-prnt-002"][data-part="stmt"]')).toHaveCount(0);
  const stored = await page.evaluate((key) => localStorage.getItem(key), `algoflow:program:${id}`);
  expect(JSON.parse(stored ?? "null")).toMatchObject({ main: [] });
});

test("a program deleted in another page is left for the Playground and stays deleted", async ({
  context,
  page,
}) => {
  const id = "play-deleteother1";
  await seedProgram(page, id, { ...createStoredProgram([]), title: "Doomed" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await expect(page.getByTestId("program-title")).toHaveValue("Doomed");
  const other = await context.newPage();
  await other.goto("/#/play");
  await other.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  await other.getByTestId("delete-dialog").getByRole("button", { name: "Delete" }).click();
  await expect(other.getByTestId("playground-row")).toHaveCount(0);
  await expect(page.getByTestId("playground")).toBeVisible();
  await expect(page.getByTestId("playground-row")).toHaveCount(0);
  await other.reload();
  await expect(other.getByTestId("playground-row")).toHaveCount(0);
  const stored = await page.evaluate((key) => localStorage.getItem(key), `algoflow:program:${id}`);
  expect(stored).toBeNull();
});
