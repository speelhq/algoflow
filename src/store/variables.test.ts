// The lines of `Variables` that the learner opened, each kept by its routine and its place
// (`pages.md`, Result tab).
import { beforeEach, describe, expect, it } from "vitest";
import { openKey, useVariables } from "./variables";

describe("useVariables", () => {
  beforeEach(() => useVariables.getState().closeAll());

  it("opens a line, and closes it at the next toggle", () => {
    useVariables.getState().toggle("main", '["nums"]');
    expect(useVariables.getState().opened).toEqual(new Set([openKey("main", '["nums"]')]));
    useVariables.getState().toggle("main", '["nums"]');
    expect(useVariables.getState().opened.size).toBe(0);
  });

  it("keeps a line of one routine apart from the same place in another", () => {
    useVariables.getState().toggle("main", '["nums"]');
    useVariables.getState().toggle("fn-1", '["nums"]');
    useVariables.getState().toggle("main", '["nums"]');
    expect(useVariables.getState().opened).toEqual(new Set([openKey("fn-1", '["nums"]')]));
  });
});
