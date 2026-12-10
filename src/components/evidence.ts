import type { MeasureRun } from "../core/types";
import { summarizeRun, type QualityStatus } from "../core/card";

export type Evidence =
  | { kind: "none" }
  | { kind: "stale"; st: QualityStatus; demo: boolean }
  | { kind: "demo"; st: QualityStatus }
  | { kind: "run"; st: QualityStatus };

/** What is known about one model's quality on this prompt. A run made on
 *  another prompt or reply cap is stale: never a pass, never a fail. */
export function evidenceFor(runs: MeasureRun[], modelId: string, fingerprint: string): Evidence {
  const run = runs.find((r) => r.modelId === modelId);
  if (!run) return { kind: "none" };
  const st = summarizeRun(run);
  if (run.ranAgainst !== fingerprint) return { kind: "stale", st, demo: run.source === "demo" };
  if (run.source === "demo") return { kind: "demo", st };
  return { kind: "run", st };
}

/** Badge words for a model's evidence, shared by the headline and the island. */
export function evidenceBadge(ev: Evidence): { tone: "good" | "warn" | "muted"; long: string; short: string } {
  if (ev.kind === "run" && ev.st.state === "passed") return { tone: "good", long: "Passed your check", short: "Passed" };
  if (ev.kind === "run" && ev.st.state === "failed")
    return { tone: "warn", long: `${ev.st.passed} of ${ev.st.total} passed`, short: `${ev.st.passed}/${ev.st.total}` };
  if (ev.kind === "run") return { tone: "warn", long: "Check not finished", short: "Partial" };
  if (ev.kind === "stale") return { tone: "muted", long: "Re-check needed", short: "Re-check" };
  return { tone: "warn", long: "Quality untested", short: "Untested" };
}
