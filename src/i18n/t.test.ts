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
    expect(t("block.each.label")).toBe("For loop");
  });

  it("the endless notice holds the error's hint once, with no number", () => {
    const message = errorText({ code: "E_EVENT_LIMIT", params: {} });
    expect(t("run.endless", { message })).toBe(
      "This run was stopped before it reached its end. The loop does not seem to end; check its condition.",
    );
  });

  it("interpolates {name} params and leaves unknown placeholders alone", () => {
    expect(t("error.E_KEY", { key: 7 })).toBe("Key 7 does not exist");
    expect(interpolate("{a} and {b}", { a: "x" })).toBe("x and {b}");
  });

  it("cuts a text into its own words and each parameter's value, which join into t()'s text", () => {
    const params = { what: toCodeText("nums[2]"), value: 5 };
    const parts = tParts("run.narrate.read", params);
    expect(parts).toEqual([
      { text: "Read ", code: false },
      { text: "nums[2]", code: true },
      { text: ": ", code: false },
      { text: "5", code: false },
    ]);
    expect(parts.map((part) => part.text).join("")).toBe(t("run.narrate.read", params));
  });

  it("does not read placeholders from Object.prototype", () => {
    expect(interpolate("{toString} {constructor}", {})).toBe("{toString} {constructor}");
  });

  it("a message writes its op parameter as the label of that block", () => {
    expect(errorText({ code: "E_VALUE", params: { op: "call:abs", type: "str" } })).toBe(
      "Absolute value cannot be used on str",
    );
    expect(errorText({ code: "E_NUMBER_TEXT", params: { op: "call:int", text: "4.2" } })).toBe(
      'As whole number cannot read the text "4.2"',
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
