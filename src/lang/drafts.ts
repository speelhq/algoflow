// What a draft's text writes in its slot (`language.md`, Expressions, Drafts): the one rule that
// `validate()` and `migrate()` both read.
import { isParseError, parse, parseArgs, type ParseError } from "@/python/parse";
import { findSlot } from "@/blocks/registry";
import type { Block, Expr } from "./types";
import { findVariableName, isTarget, type ExprRole } from "./walk";

/** What a slot's declaration says of the text it holds: its role, and whether it holds an item. */
export type SlotReading = { role: ExprRole; item?: true };

/**
 * What `text` writes in a slot that `reading` describes: its value, or why it is none. An `exprs`
 * slot's text is its values separated by commas, a `target` slot keeps only a target, and one that
 * declares `item` no variable.
 */
export function parseSlotText(
  reading: SlotReading,
  text: string,
): { value: Expr | Expr[] } | { error: ParseError | "E_NOT_TARGET" | "E_NOT_ITEM" } {
  const parsed = reading.role === "exprs" ? parseArgs(text) : parse(text);
  if (isParseError(parsed)) return { error: parsed };
  const mismatch = findSlotMismatch(reading, parsed);
  return mismatch ? { error: mismatch } : { value: parsed };
}

/**
 * Why a slot that `reading` describes can't keep `value`, or undefined when it can: a `target` slot
 * keeps only a target, and one that declares `item` no variable.
 */
export function findSlotMismatch(
  reading: SlotReading,
  value: Expr | Expr[],
): "E_NOT_TARGET" | "E_NOT_ITEM" | undefined {
  if (reading.role !== "target") return undefined;
  if (Array.isArray(value) || !isTarget(value)) return "E_NOT_TARGET";
  if (reading.item && findVariableName(value) !== undefined) return "E_NOT_ITEM";
  return undefined;
}

/** The reading of slot `name` of `block`, as its block definition declares it. */
export function getSlotReading(block: Block, name: string): SlotReading {
  const slot = findSlot(block, name);
  if (slot?.role !== "expr" && slot?.role !== "target" && slot?.role !== "exprs")
    throw new Error(`${name} holds no expression`);
  return slot;
}
