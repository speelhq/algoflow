// Open in Playground; Export's file name and Import's validation.
import { describe, expect, it } from "vitest";
import { ast, createProgramWithInputs } from "@/blocks/testing";
import { emit } from "@/python/emit";
import { exportName, parseProgramFile, playgroundCopy, shownTitle } from "./programs";

const { print, v, program } = ast;

describe("whole-program actions", () => {
  it("each input becomes an assignment of the case's value, titled as asked", () => {
    const made = createProgramWithInputs({ n: 15, name: "Ada", nums: [4, 9] }, [
      print(v("n"), v("name")),
    ]);
    const copy = playgroundCopy(made.program, "FizzBuzz", made.inputs);
    expect(copy.title).toBe("FizzBuzz");
    expect(copy.inputs).toEqual([]);
    expect(emit(copy, {}).code).toBe(emit(made.program, made.inputs).code);
    expect(copy.main).toHaveLength(4);
  });

  it("an input no block can write is refused, not dropped", () => {
    // No dict block exists yet, so a dict cannot be written as an assignment.
    const made = createProgramWithInputs({ d: { a: 1 } }, [print(v("d"))]);
    expect(() => playgroundCopy(made.program, "Dicts", made.inputs)).toThrow(
      'no block writes the value of input d: {"a":1}',
    );
  });

  it("a title of only spaces shows as the untitled name, and any other as typed", () => {
    expect(shownTitle("")).toBe("Untitled");
    expect(shownTitle("  ")).toBe("Untitled");
    expect(shownTitle(" Squares")).toBe(" Squares");
  });

  it("Export writes <title>.algoflow.json, a title of only spaces as the untitled name", () => {
    expect(exportName("Squares")).toBe("Squares.algoflow.json");
    expect(exportName("  ")).toBe("Untitled.algoflow.json");
    expect(exportName(" Squares")).toBe(" Squares.algoflow.json");
  });

  it("Import accepts a program that migrates and rejects anything else", () => {
    const p = program([print(v("x"))]);
    expect(parseProgramFile(JSON.stringify(p))).toEqual(p);
    expect(parseProgramFile("{nope")).toBeUndefined();
    expect(parseProgramFile(JSON.stringify({ version: 9 }))).toBeUndefined();
  });
});
