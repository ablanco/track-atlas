export type CounterStatus = "normal" | "approaching" | "limit" | "exceeded";
export type CounterUnit = "characters" | "tags";

export type CounterState = {
  status: CounterStatus;
  remaining: number;
  excess: number;
  threshold: number;
};

export type CounterAnnouncement =
  | {
      kind: "approaching" | "limit" | "exceeded";
      remaining: number;
      excess: number;
    }
  | { kind: "clear" }
  | null;

export function getCounterState(
  count: number,
  max: number,
  warningRatio = 0.8,
): CounterState {
  const safeCount = Math.max(0, count);
  const safeMax = Math.max(0, max);
  const threshold = Math.ceil(safeMax * warningRatio);
  const remaining = Math.max(0, safeMax - safeCount);
  const excess = Math.max(0, safeCount - safeMax);
  const status: CounterStatus =
    safeCount > safeMax
      ? "exceeded"
      : safeCount === safeMax
        ? "limit"
        : safeCount >= threshold
          ? "approaching"
          : "normal";
  return { status, remaining, excess, threshold };
}

export function getCounterAnnouncement(
  previousStatus: CounterStatus,
  nextState: CounterState,
): CounterAnnouncement {
  if (previousStatus === nextState.status) return null;
  if (nextState.status === "normal") return { kind: "clear" };
  if (nextState.status === "approaching") {
    if (previousStatus === "normal" || previousStatus === "exceeded") {
      return {
        kind: "approaching",
        remaining: nextState.remaining,
        excess: 0,
      };
    }
    return { kind: "clear" };
  }
  if (nextState.status === "limit") {
    return { kind: "limit", remaining: 0, excess: 0 };
  }
  return {
    kind: "exceeded",
    remaining: 0,
    excess: nextState.excess,
  };
}
