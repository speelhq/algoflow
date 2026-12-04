// A drag of a statement onto a connector: where it lands, which connectors accept it, and
// why a drop is refused (a `break`, `continue`, or `return` taken out of where it may stand).
import { errorText } from "@/i18n/t";
import { findRegion, findStmt, moveStmt } from "@/lang/edit";
import type { NodeId, Place, Program } from "@/lang/types";
import { findPlacementError } from "@/lang/validate";
import { idsUnder } from "@/lang/walk";

/** `place` counted as `moveStmt` counts it: after the moved statement has left its region. */
export function moveTarget(program: Program, id: NodeId, place: Place): Place {
  const from = findStmt(program, id);
  const same = from !== undefined && from.region === findRegion(program, place);
  return same && from.index < place.index ? { ...place, index: place.index - 1 } : place;
}

/** False for a place inside statement `id` itself: its own regions accept no drop. */
export function accepts(program: Program, id: NodeId, place: Place): boolean {
  if (place.parent === id) return false;
  const found = findStmt(program, id);
  return !found || ![...idsUnder([found.stmt])].includes(place.parent);
}

/** The program after the move, or the message of the placement rule the move would break. */
export function tryMove(
  program: Program,
  id: NodeId,
  place: Place,
): { program: Program } | { refused: string } {
  const found = findStmt(program, id);
  const refused = found && findPlacementError(program, [found.stmt], place);
  if (refused) return { refused: errorText(refused) };
  return { program: moveStmt(program, id, moveTarget(program, id, place)) };
}
