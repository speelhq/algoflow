// Every challenge file is bundled; the list follows the plans.
import { describe, expect, it, vi } from "vitest";
import { findVisitOffGraph, runAll } from "@/blocks/testing";
import { CHALLENGES, getPlanChallenges, findChallenge, PLANS, getChallengePlan } from "./index";
import { testSeed } from "./types";

describe("challenge bundle", () => {
  it("loads every challenges/*.json with id, tests, and solution; plans.json is not one", () => {
    expect(CHALLENGES).not.toHaveLength(0);
    for (const challenge of CHALLENGES) {
      expect(challenge.tests.length).toBeGreaterThanOrEqual(3);
      expect(challenge.solution.challengeId).toBe(challenge.id);
      expect(challenge.difficulty).toMatch(/^(easy|medium|hard)$/);
      expect(challenge.topics.length).toBeGreaterThan(0);
    }
    expect(CHALLENGES.some((c) => c.id === "plans")).toBe(false);
  });

  it("lists each plan's members in its order, the plans in theirs", () => {
    expect(CHALLENGES.map((c) => c.id)).toEqual(PLANS.flatMap((plan) => plan.problems));
    for (const plan of PLANS)
      expect(getPlanChallenges(plan).map((c) => c.id)).toEqual(plan.problems);
  });

  it("finds the plan of each challenge; an id in no plan throws", () => {
    for (const plan of PLANS)
      for (const id of plan.problems) expect(getChallengePlan(id)).toBe(plan);
    expect(() => getChallengePlan("nope")).toThrow('challenge "nope" is in no plan');
  });

  it("a plan member with no file fails the bundle at load", async () => {
    vi.resetModules();
    vi.doMock("../../challenges/plans.json", () => ({
      default: [{ id: "p", title: { en: "P" }, description: { en: "D" }, problems: ["nope"] }],
    }));
    try {
      await expect(import("./index")).rejects.toThrow('plan "p" lists "nope", which has no file');
    } finally {
      vi.doUnmock("../../challenges/plans.json");
      vi.resetModules();
    }
  });

  it("every visit of each solution's run is reached along its flow graph's edges", () => {
    for (const challenge of CHALLENGES) {
      for (const test of challenge.tests) {
        const { events } = runAll(challenge.solution, test.inputs, testSeed(test));
        expect(findVisitOffGraph(challenge.solution, events)).toBeUndefined();
      }
    }
  });

  it("looks up by id", () => {
    expect(findChallenge("fizzbuzz")?.title.en).toBe("FizzBuzz");
    expect(findChallenge("nope")).toBeUndefined();
    expect(findChallenge(undefined)).toBeUndefined();
  });
});
