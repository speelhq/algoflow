import { afterEach, describe, expect, it, vi } from "vitest";
import { flatten } from "./flatten";
import {
  errorText,
  getLocale,
  interpolate,
  setLocale,
  t,
  toCodeText,
  tParts,
  type MessageKey,
} from "./t";

describe("t", () => {
  afterEach(() => {
    setLocale("en");
    vi.restoreAllMocks();
  });

  it("returns the en text for a nested key", () => {
    expect(t("app.name")).toBe("AlgoFlow");
    expect(t("block.each.label")).toBe("Repeat for each value");
  });

  it("the event limit's message names a loop and the amount of work, with no number", () => {
    expect(errorText({ code: "E_EVENT_LIMIT", params: {} })).toBe(
      "This run went on too long and was stopped. A loop may never end, or the program may do too much work",
    );
  });

  it("interpolates {name} params and leaves unknown placeholders alone", () => {
    expect(t("error.E_KEY", { key: 7 })).toBe("Key 7 does not exist");
    expect(interpolate("{a} and {b}", { a: "x" })).toBe("x and {b}");
  });

  it("cuts a text into its own words and each parameter's value, which join into t()'s text", () => {
    const params = { what: toCodeText("nums[2]"), value: 5 };
    const parts = tParts("run.narrate.write", params);
    expect(parts).toEqual([
      { text: "nums[2]", code: true },
      { text: " is now ", code: false },
      { text: "5", code: false },
    ]);
    expect(parts.map((part) => part.text).join("")).toBe(t("run.narrate.write", params));
  });

  it("cuts a phrase into its words and its code, joining the code that follows code", () => {
    const params = {
      what: ["a list", toCodeText("["), toCodeText("1"), toCodeText("]")],
      value: 5,
    };
    expect(tParts("run.narrate.write", params)).toEqual([
      { text: "a list", code: false },
      { text: "[1]", code: true },
      { text: " is now ", code: false },
      { text: "5", code: false },
    ]);
    expect(t("run.narrate.write", params)).toBe("a list[1] is now 5");
  });

  it("keeps a parameter's empty code as a part, and leaves out empty words", () => {
    expect(tParts("run.narrate.print", { text: toCodeText("") })).toEqual([
      { text: "Printed ", code: false },
      { text: "", code: true },
    ]);
  });

  it("does not read placeholders from Object.prototype", () => {
    expect(interpolate("{toString} {constructor}", {})).toBe("{toString} {constructor}");
  });

  it("a message writes each param as the error holds it", () => {
    expect(errorText({ code: "E_VALUE", params: { name: "abs", type: "str" } })).toBe(
      "abs cannot be used on str",
    );
    expect(errorText({ code: "E_NUMBER_TEXT", params: { name: "int", text: "4.2" } })).toBe(
      'int cannot read the text "4.2"',
    );
    expect(errorText({ code: "E_OPERAND", params: { type: "str" } })).toBe(
      "str cannot be used in this operation",
    );
    expect(errorText({ code: "E_LOOP_VALUES", params: { type: "int" } })).toBe(
      "A for loop can go through a list, a text, or a range, not int",
    );
    expect(errorText({ code: "E_EMPTY_RANGE", params: { a: 5, b: 1 } })).toBe(
      "There is no whole number from 5 to 1",
    );
  });

  it("returns the key itself for an unknown key and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(t("nope.missing" as MessageKey)).toBe("nope.missing");
    expect(warn).toHaveBeenCalledOnce();
  });

  it("falls back to en for a key the ja catalog lacks", () => {
    setLocale("ja");
    expect(getLocale()).toBe("ja");
    expect(t("app.name")).toBe("AlgoFlow");
  });

  it("flatten produces dotted keys and rejects non-string leaves", () => {
    expect(flatten({ a: { b: "x" }, c: "y" })).toEqual({ "a.b": "x", c: "y" });
    expect(() => flatten({ a: 1 })).toThrow(/non-string leaf/);
  });
});
