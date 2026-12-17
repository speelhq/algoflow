// What every registered block definition owes the catalog and the chart.
import { describe, expect, it } from "vitest";
import en from "@/i18n/en.json";
import { flatten } from "@/i18n/flatten";
import { CATEGORIES } from "./categories";
import { BLOCK_DEFS } from "./registry";
import { isLoopDef, isNamedSlot, type BlockDef, type Flow, type Slot } from "./types";

const keys = new Set(Object.keys(flatten(en)));

function regionsIn(flow: Flow): string[] {
  if ("branch" in flow) return [flow.branch.yes, flow.branch.no];
  if ("jump" in flow) return [];
  return "loop" in flow ? [flow.loop.body] : [flow.each.body];
}

/** The slot a diamond's condition is in, for the forms that draw one. */
function conditionIn(flow: Flow): string | undefined {
  if ("branch" in flow) return flow.branch.cond;
  return "loop" in flow ? flow.loop.cond : undefined;
}

/** Whether the block menu lists the block definition among the statements. */
const isStatementDef = (def: BlockDef) => def.shape === "stmt" || def.statement === true;

/** Whether `slot` is a statement method's receiver (`blocks.md`, Slots). */
const isReceiver = (def: BlockDef, slot: Slot) =>
  def.shape === "expr" && def.statement === true && slot.name === "obj";

/** The slots and parameters a statement's lines write as fields. */
function lineFields(def: BlockDef): string[] {
  const placeholders = (def.lines ?? []).flatMap((line) =>
    [...line.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? ""),
  );
  return placeholders.filter((name) => {
    const slot = def.slots.find((each) => each.name === name);
    // A loop's variable that the application names is drawn as text, in no field.
    return slot === undefined
      ? def.params?.some((param) => param.name === name)
      : !isNamedSlot(slot);
  });
}

describe("registry", () => {
  it("the categories are in menu order", () => {
    expect(CATEGORIES).toEqual([
      "output",
      "variables",
      "conditions",
      "loops",
      "lists",
      "functions",
    ]);
  });

  it("each statement that the menu lists declares the category blocks.md gives it, and no other block definition declares one", () => {
    const rows = [...BLOCK_DEFS.values()].flatMap((def) =>
      def.category === undefined ? [] : [`${def.key} | ${def.category}`],
    );
    expect(rows).toEqual([
      "assign | variables",
      "if | conditions",
      "each | loops",
      "while | loops",
      "break | loops",
      "continue | loops",
      "print | output",
      "return | functions",
      "swap | variables",
      "method:append | lists",
      "method:insert | lists",
    ]);
  });

  it("a block definition with a category is a statement or declares `statement`", () => {
    for (const def of BLOCK_DEFS.values()) {
      if (def.category !== undefined) expect(isStatementDef(def), def.key).toBe(true);
    }
  });

  it("only an expression has a literal, an operator, or a name slot", () => {
    const fixedSlots = (def: BlockDef) =>
      def.slots.filter(
        (slot) => slot.role === "literal" || slot.role === "operator" || slot.role === "name",
      );
    const statements = [...BLOCK_DEFS.values()].filter((def) => def.shape === "stmt");
    expect(statements.length).toBeGreaterThan(0);
    for (const def of statements) expect(fixedSlots(def), def.key).toEqual([]);
    const roles = [...BLOCK_DEFS.values()].flatMap((def) =>
      fixedSlots(def).map((slot) => slot.role),
    );
    expect(new Set(roles)).toEqual(new Set(["literal", "operator", "name"]));
  });

  it("every expression slot of a statement, and a statement method's receiver, declares a hint, and no other slot does", () => {
    for (const def of BLOCK_DEFS.values()) {
      for (const slot of def.slots) {
        if (slot.role !== "expr" && slot.role !== "target" && slot.role !== "exprs") continue;
        const hint = slot.hint ?? "";
        if (def.shape === "stmt" || isReceiver(def, slot))
          expect(hint, `${def.key}.${slot.name}`).not.toBe("");
        else expect(slot.hint, `${def.key}.${slot.name}`).toBeUndefined();
      }
    }
  });

  it("only a statement method's receiver declares a kind, the kind that is also its hint", () => {
    for (const def of BLOCK_DEFS.values()) {
      for (const slot of def.slots) {
        if (slot.role !== "expr") continue;
        if (isReceiver(def, slot)) expect(slot.kind, `${def.key}.${slot.name}`).toBe(slot.hint);
        else expect(slot.kind, `${def.key}.${slot.name}`).toBeUndefined();
      }
    }
  });

  it("a binding slot stores an expression slot of its block, a loop's none, and swap's each other", () => {
    const stored = [...BLOCK_DEFS.values()].flatMap((def) =>
      def.slots.flatMap((slot) =>
        slot.role === "target" && slot.binds ? [{ def, stores: slot.stores }] : [],
      ),
    );
    expect(stored.map(({ def }) => def.key).toSorted()).toEqual(["assign", "each"]);
    for (const { def, stores } of stored) {
      if (isLoopDef(def)) expect(stores, def.key).toBeUndefined();
      else expect(def.slots.find((slot) => slot.name === stores)?.role, def.key).toBe("expr");
    }
    // A slot that doesn't bind stores only another target of its block, as swap's do.
    for (const def of BLOCK_DEFS.values()) {
      for (const slot of def.slots) {
        if (slot.role !== "target" || slot.binds || slot.stores === undefined) continue;
        const other = def.slots.find((each) => each.name === slot.stores);
        expect([other?.role, other === slot], def.key).toEqual(["target", false]);
      }
    }
  });

  it("break jumps out of the innermost loop, continue into its next pass, and return to End", () => {
    expect(BLOCK_DEFS.get("break")?.flow).toEqual({ jump: "exit" });
    expect(BLOCK_DEFS.get("continue")?.flow).toEqual({ jump: "next" });
    expect(BLOCK_DEFS.get("return")?.flow).toEqual({ jump: "end" });
  });

  it("every block definition has label and help, and its notation no catalog key", () => {
    for (const key of BLOCK_DEFS.keys()) {
      for (const part of ["label", "help"]) {
        expect(keys.has(`block.${key}.${part}`), `block.${key}.${part}`).toBe(true);
      }
      expect(
        [...keys].filter((k) => k.startsWith(`block.${key}.template`)),
        key,
      ).toEqual([]);
    }
  });

  it("each slot and parameter a statement's editor shows as a field has its name, and no other has one", () => {
    for (const def of BLOCK_DEFS.values()) {
      if (!isStatementDef(def)) continue;
      const fields = lineFields(def);
      for (const name of [...def.slots.map((slot) => slot.name), ...fields]) {
        const key = `block.${def.key}.slot.${name}`;
        expect(keys.has(key), key).toBe(fields.includes(name));
      }
    }
  });

  it("each expr slot of a block definition with a precedence declares its side", () => {
    for (const def of BLOCK_DEFS.values()) {
      if (def.shape !== "expr" || !def.precedence) continue;
      for (const slot of def.slots) {
        if (slot.role === "expr") expect(slot.side, `${def.key}.${slot.name}`).toBeDefined();
      }
    }
  });

  it("each block definition declares its value slots in the order its notation shows them", () => {
    for (const def of BLOCK_DEFS.values()) {
      const valued = def.slots
        .filter((slot) => slot.role === "expr" || slot.role === "exprs" || slot.role === "target")
        .map((slot) => slot.name);
      const shown = [...def.notation(def.create()).matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .filter((name) => name !== undefined && valued.includes(name));
      expect(shown, def.key).toEqual(valued.filter((name) => shown.includes(name)));
    }
  });

  it("each statement declares the editor's lines as blocks.md, Editor lines, gives them", () => {
    const rows = [...BLOCK_DEFS.values()].flatMap((def) =>
      (def.lines ?? []).map((line) => `${def.key} | ${line}`),
    );
    expect(rows).toEqual([
      "assign | {target} ← {value}",
      "if | if {cond}",
      "each | for {var} in {values}",
      "while | while {cond}",
      "print | print({args})",
      "expr | {expr}",
      "return | return {value}",
      "swap | {a} ↔ {b}",
      "method:append | {obj}.append({value})",
      "method:insert | {obj}.insert({position}, {value})",
    ]);
  });

  it("only a statement or a statement method declares lines, no line has a catalog key, and each field is in one line", () => {
    expect([...keys].filter((key) => /^block\.[^.]+\.line\./.test(key))).toEqual([]);
    for (const def of BLOCK_DEFS.values()) {
      expect(def.lines !== undefined, def.key).toBe(isStatementDef(def));
      const placeholders = (def.lines ?? []).flatMap((line) =>
        [...line.matchAll(/\{(\w+)\}/g)].map((match) => match[1]),
      );
      // A statement's edited slots, and a statement method's receiver and parameters.
      const fields =
        def.shape === "stmt"
          ? def.slots
              .filter(
                (slot) =>
                  (slot.role === "expr" || slot.role === "target" || slot.role === "exprs") &&
                  !isNamedSlot(slot),
              )
              .map((slot) => slot.name)
          : isStatementDef(def)
            ? ["obj", ...(def.params ?? []).map((param) => param.name)]
            : [];
      for (const name of fields) {
        const times = placeholders.filter((each) => each === name).length;
        expect(times, `${def.key}.${name}`).toBe(1);
      }
    }
  });

  it("expression blocks declare the value list's entries in the table's order", () => {
    const any = "number,text,truefalse,none,list,dict";
    const rows = [...BLOCK_DEFS.values()].flatMap((def) =>
      (def.entries ?? []).map((entry) =>
        [def.key, entry.name, entry.group, entry.on?.join(",") ?? "", entry.typed ?? ""].join(
          " | ",
        ),
      ),
    );
    expect(rows).toEqual([
      "str |  | values |  | ",
      "bool | true | values |  | ",
      "bool | false | values |  | ",
      "none |  | values |  | ",
      "list | empty | values |  | []",
      "unop | not | conditions |  | not",
      "call:randint |  | calculate |  | randint",
      "call:range |  | calculate |  | range",
      "index |  | items | list | [",
      "call:len |  | items | list,text,dict | len",
      "call:sum |  | items | list | sum",
      "binop | and | conditions | truefalse | and",
      "binop | or | conditions | truefalse | or",
      "binop | add | calculate | number,text | +",
      "binop | sub | calculate | number | -",
      "binop | mul | calculate | number | *",
      "binop | div | calculate | number | /",
      "binop | mod | calculate | number | %",
      "binop | floorDiv | calculate | number | //",
      "binop | pow | calculate | number | **",
      "binop | join | items | list | ",
      `binop | eq | compare | ${any} | ==`,
      `binop | ne | compare | ${any} | !=`,
      "binop | lt | compare | number,text | <",
      "binop | le | compare | number,text | <=",
      "binop | gt | compare | number,text | >",
      "binop | ge | compare | number,text | >=",
      `binop | in | compare | ${any} | in`,
      "call:abs |  | calculate | number | abs",
      "call:max |  | calculate | number,text | max",
      "call:min |  | calculate | number,text | min",
      `call:str |  | convert | ${any} | str`,
      "call:int |  | convert | number,text | int",
      "call:float |  | convert | number,text | float",
    ]);
  });

  it("no two entries name the same keys", () => {
    const typed = [...BLOCK_DEFS.values()].flatMap((def) =>
      (def.entries ?? []).flatMap((entry) => (entry.typed === undefined ? [] : [entry.typed])),
    );
    expect(typed.length).toBeGreaterThan(0);
    expect(new Set(typed).size).toBe(typed.length);
  });

  it("a named entry has its label and help, and no help names the entry's keys", () => {
    for (const def of BLOCK_DEFS.values()) {
      for (const entry of def.entries ?? []) {
        const base = entry.name === "" ? `block.${def.key}` : `block.${def.key}.${entry.name}`;
        expect(keys.has(`${base}.label`), `${base}.label`).toBe(true);
        const help = flatten(en)[`${base}.help`] ?? "";
        expect(help, base).not.toContain("Type `");
        // A call written in the help would repeat the keys that the explanation line writes.
        if (entry.typed !== undefined) expect(help, base).not.toContain(`${entry.typed}(`);
      }
    }
  });

  it("a flow names the body slots of its block, and a diamond's condition an expr slot", () => {
    const drawn = [...BLOCK_DEFS.values()].filter((def) => def.flow);
    expect(new Set(drawn.map((def) => def.key))).toEqual(
      new Set(["if", "while", "each", "break", "continue", "return"]),
    );
    for (const def of drawn) {
      const regions = def.flow ? regionsIn(def.flow) : [];
      const bodies = def.slots.filter((slot) => slot.role === "body").map((slot) => slot.name);
      expect(new Set(regions)).toEqual(new Set(bodies));
      const cond = def.flow ? conditionIn(def.flow) : undefined;
      if (cond !== undefined) {
        expect(def.slots.find((slot) => slot.name === cond)?.role, def.key).toBe("expr");
      }
    }
  });

  it("a loop over values names its variable, values, and body slots, and its block definition gives the names", () => {
    for (const def of BLOCK_DEFS.values()) {
      if (!def.flow || !("each" in def.flow)) continue;
      const { var: target, values } = def.flow.each;
      const slot = (name: string) => def.slots.find((each) => each.name === name);
      expect(slot(target), def.key).toMatchObject({ role: "target", binds: true, names: true });
      expect(slot(values), def.key).toMatchObject({ role: "expr", iterated: true });
      expect(def.names, def.key).toBeDefined();
    }
  });

  it("a statement's menu entries have their labels and helps", () => {
    for (const def of BLOCK_DEFS.values()) {
      for (const entry of def.menu ?? []) {
        for (const part of ["label", "help"]) {
          const key = `block.${def.key}.${entry.name}.${part}`;
          expect(keys.has(key), key).toBe(true);
        }
      }
    }
  });
});
