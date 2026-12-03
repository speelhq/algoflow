import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import { finish, collectOutcome } from "./outcome";
import { run } from "./run";

const { assign, num, print, v, program } = ast;

describe("finish and collectOutcome", () => {
  it("finish returns the Done of the run", () => {
    const runner = run(program([assign("x", num(2))]), {}, 1);
    const done = finish(runner);
    expect(done).toEqual({ type: "done", events: 2, visits: 1 });
  });

  it("next() after the end returns the same Done, after done and after an error", () => {
    const finished = run(program([assign("x", num(2))]), {}, 1);
    const done = finish(finished);
    expect(finished.next()).toBe(done);
    expect(finished.next()).toBe(done);

    const failed = run(program([print(v("missing"))]), {}, 1);
    const error = finish(failed);
    expect(error.type).toBe("error");
    expect(failed.next()).toBe(error);
  });

  it("collectOutcome reports main variables as Data, stdout, and draws", () => {
    const runner = run(program([assign("x", num(2)), print(v("x"))]), {}, 1);
    const done = finish(runner);
    expect(collectOutcome(runner, done)).toEqual({
      done,
      stdout: ["2"],
      vars: { x: 2 },
      draws: [],
    });
  });
});
