// A chart node with a diagnostic shows a mark, and its block's editor shows the message below the
// field to change (`chart.md`, Editing on the chart, Diagnostics; `editor.md`, Block editor,
// Diagnostics).
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createDeclareFirstProgram, createStoredProgram, seedProgram, seedProgress } from "./seed";

const NO_VALUE = "Variable total gets a value only on some paths through the if or loop above";

test.beforeEach(async ({ page }) => {
  await seedProgress(page, {});
});

/** The chart node of a statement. */
const chartNode = (page: Page, id: string) =>
  page.locator(`[data-block="${id}"][data-part="stmt"]`);

/** Clicks a chart node's shape at its left edge, left of its text and below its mark. */
const clickEdge = (node: Locator) =>
  node.locator("[data-shape]").click({ position: { x: 4, y: 20 } });

/** The marks on the chart, the open editor, its messages, and its fields. */
const parts = (page: Page) => {
  const editor = page.getByTestId("block-editor");
  return {
    marks: page.getByTestId("diagnostic-mark"),
    editor,
    messages: editor.getByRole("alert"),
    fields: editor.locator("[data-value-line]"),
  };
};

/** `x = <value>`, its value as given. */
const createAssignmentOf = (value: Record<string, unknown>) => ({
  id: "dgn-asg0-001",
  type: "assign",
  target: { id: "dgn-tgt-0002", type: "var", name: "x" },
  value,
});

test("the editor shows the message below the field, wherever a click opens it, and the chart node its mark while the editor is closed", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.goto("/#/p/fizzbuzz");
  const { marks, editor, messages, fields } = parts(page);
  const node = chartNode(page, "dgn-prnt-001");
  await expect(marks).toHaveCount(1);
  // Hovering shows nothing.
  await node.hover();
  await expect(page.getByText(NO_VALUE)).toHaveCount(0);
  const openers = {
    "the wrong value": () => node.getByText("total").click(),
    "the block's edge": () => clickEdge(node),
    "the mark": () => marks.click(),
  };
  for (const [name, open] of Object.entries(openers)) {
    await test.step(`a click on ${name}`, async () => {
      await open();
      await expect(messages).toHaveText([NO_VALUE]);
      await expect(fields).toHaveAttribute("aria-invalid", "true");
      await expect(fields).toHaveAccessibleDescription(NO_VALUE);
      const field = (await fields.boundingBox())!;
      const message = (await messages.boundingBox())!;
      expect(message.y).toBeGreaterThanOrEqual(field.y + field.height);
      expect(message.y - (field.y + field.height)).toBeLessThan(16);
      await expect(marks).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(editor).toHaveCount(0);
      await expect(marks).toHaveCount(1);
    });
  }
});

test("a message ends at the first change to its field, and comes back once the keyboard leaves a value still wrong", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.goto("/#/p/fizzbuzz");
  const { marks, editor, messages, fields } = parts(page);
  await chartNode(page, "dgn-prnt-001").getByText("total").click();
  await expect(messages).toHaveText([NO_VALUE]);
  await page.keyboard.type("tot");
  await expect(messages).toHaveCount(0);
  await expect(fields).not.toHaveAttribute("aria-invalid", "true");
  await editor.getByLabel("Caption").focus();
  await expect(messages).toHaveText(["Variable tot has no value yet"]);
  await expect(fields).toHaveAttribute("aria-invalid", "true");
  // The repair ends the message and the mark.
  await fields.fill("1");
  await editor.getByLabel("Caption").focus();
  await expect(messages).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(marks).toHaveCount(0);
  // An undo in the field brings back an earlier value, and its message with it.
  await chartNode(page, "dgn-prnt-001").getByText("1").click();
  await expect(fields).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(messages).toHaveCount(1);
});

test("Run reports the field that the learner is still filling", async ({ page }) => {
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.goto("/#/p/fizzbuzz");
  const { messages, fields } = parts(page);
  await clickEdge(chartNode(page, "dgn-prnt-001"));
  await fields.fill("tot");
  await expect(messages).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(messages).toHaveText(["Variable tot has no value yet"]);
  await page.keyboard.type("a");
  await expect(messages).toHaveCount(0);
});

test("a block just inserted shows no message for the field that it opens on until the keyboard leaves it", async ({
  page,
}) => {
  const greet = { id: "dgn-func-001", name: "greet", params: ["name"], body: [] };
  await seedProgram(page, "fizzbuzz", { ...createStoredProgram([]), functions: [greet] });
  await page.goto("/#/p/fizzbuzz");
  const { editor, messages, fields } = parts(page);
  await page.getByTestId("connector").first().click();
  await page.getByTestId("block-menu").getByRole("option", { name: /greet/ }).click();
  await expect(fields).toHaveValue("greet()");
  await expect(messages).toHaveCount(0);
  await editor.getByLabel("Caption").focus();
  await expect(messages).toHaveText(["greet needs 1 values (got 0)"]);
});

test("the message of no field is below the block's lines, or alone in a block with none", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", createStoredProgram([{ id: "dgn-brk0-001", type: "break" }]));
  await page.goto("/#/p/fizzbuzz");
  const { marks, messages } = parts(page);
  await expect(marks).toHaveCount(1);
  await chartNode(page, "dgn-brk0-001").click();
  await expect(messages).toHaveText(["This block only works inside a loop"]);
});

test("an empty slot shows no mark until Run leads to it, and then keeps its message", async ({
  page,
}) => {
  const empty = createAssignmentOf({ id: "dgn-emp0-001", type: "draft", text: "" });
  await seedProgram(page, "fizzbuzz", createStoredProgram([empty]));
  await page.goto("/#/p/fizzbuzz");
  const { marks, editor, messages, fields } = parts(page);
  await expect(page.getByTestId("chart")).toContainText("x ← value");
  await expect(marks).toHaveCount(0);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(messages).toHaveText(["Fill in this field."]);
  await expect(fields.last()).toHaveAttribute("aria-invalid", "true");
  await expect(fields.first()).not.toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(marks).toHaveCount(1);
  await marks.click();
  await expect(messages).toHaveText(["Fill in this field."]);
});

test("a draft shows its text and no mark, until Run leads to it", async ({ page }) => {
  const drafted = createAssignmentOf({ id: "dgn-drf0-001", type: "draft", text: "1 +" });
  await seedProgram(page, "fizzbuzz", createStoredProgram([drafted]));
  await page.goto("/#/p/fizzbuzz");
  const { marks, editor, messages, fields } = parts(page);
  await expect(page.getByTestId("chart")).toContainText("x ← 1 +");
  await expect(marks).toHaveCount(0);
  await page.getByTestId("tab-python").click();
  await expect(page.getByTestId("python-line").nth(1)).toHaveText("2x = 1 +");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(chartNode(page, "dgn-asg0-001")).toHaveAttribute("data-selected", "true");
  // The explanation line keeps the help.
  await expect(messages).toHaveText(["Syntax error at character 3"]);
  await expect(editor.getByTestId("explanation")).not.toContainText("Syntax error");
  await expect(fields.last()).toHaveValue("1 +");
});

test("once Run leads to a target's text that writes no target, its line underlines all of it", async ({
  page,
}) => {
  const assign = {
    id: "dgn-asg2-001",
    type: "assign",
    target: { id: "dgn-drf0-002", type: "draft", text: "a + 1" },
    value: { id: "dgn-num0-001", type: "num", value: 1, float: false, raw: "1" },
  };
  await seedProgram(page, "fizzbuzz", createStoredProgram([assign]));
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const { editor, messages } = parts(page);
  await expect(messages).toHaveText(["Only a variable or an item of a list can be given a value"]);
  // The variable keeps its own span, so the underline runs over two.
  await expect(editor.locator(".decoration-wavy")).toHaveText(["a", " + 1"]);
});
