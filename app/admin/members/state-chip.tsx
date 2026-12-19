import { stateLabels, stateTones } from "@/lib/admin-members";
import type { GateState } from "@/lib/person-state";

// A person's state as a coloured chip (ADR-027), with the words of R30.
export function StateChip({ state }: { state: GateState }) {
  return <span className={`chip chip-${stateTones[state]}`}>{stateLabels[state]}</span>;
}
