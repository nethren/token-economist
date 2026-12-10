import { useState } from "react";
import type { LintAction, LintFinding } from "../core/types";
import { fmtBand, fmtUSD } from "../core/card";
import { Expand, Icon } from "./ui";
import type { IconName } from "./iconPaths";

function actionLabel(action: LintAction): string {
  switch (action.kind) {
    case "enable-caching":
      return "Turn on caching";
    case "set-output-cap":
      return `Cap at ${action.tokens}`;
  }
}

function iconFor(f: LintFinding): IconName {
  if (f.action?.kind === "set-output-cap") return "warning-circle";
  if (f.action?.kind === "enable-caching") return "repeat";
  if (f.rule.includes("dup")) return "copy";
  return "scissors";
}

/** The amount, said the way it works: a cap bounds risk; the rest save money. */
function amountOf(f: LintFinding): string | null {
  const s = f.monthlySavingUSD;
  if (!s || s.point <= 0.005) return null;
  if (f.action?.kind === "set-output-cap") return `Bounds ${fmtUSD(s.high)}/mo of overrun`;
  const lo = Math.max(0, s.low);
  return lo > 0 && Math.abs(s.high - lo) / s.high > 0.1 ? `Saves ${fmtBand(lo, s.high)}/mo` : `Saves ${fmtUSD(s.high)}/mo`;
}

/** What the linter found, one row each. Applying changes the prompt or an
 *  assumption and offers Undo; the full explanation sits behind "Why". */
export function FixesCard({
  findings,
  onApply,
  onAction,
}: {
  findings: LintFinding[];
  onApply: (f: LintFinding) => void;
  onAction: (a: LintAction) => void;
}) {
  const [why, setWhy] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const shown = all ? findings : findings.slice(0, 4);
  const more = findings.length - shown.length;

  return (
    <>
      <div className="hd">
        <span className="ti">
          <Icon name="scissors" />
        </span>
        <h2 className="lb" id="h-fix">
          Make it cheaper
        </h2>
      </div>
      <p className="sum">
        {findings.length === 0
          ? "Nothing obvious to cut."
          : `${findings.length} ${findings.length === 1 ? "fix" : "fixes"} in this prompt.`}
      </p>
      {findings.length === 0 && <p className="sup">The prompt is tight at these numbers.</p>}
      {findings.length > 0 && (
        <ul className="fixes body">
          {shown.map((f) => {
            const amount = amountOf(f);
            const open = why === f.rule;
            return (
              <li key={f.rule} className="fix">
                <div className="fix-row">
                  <span className={`fix-ic${f.action?.kind === "set-output-cap" ? " warn" : ""}`}>
                    <Icon name={iconFor(f)} />
                  </span>
                  <div className="fix-text">
                    <span className="fix-tt">{f.title}</span>
                    {amount && <span className="fix-am num">{amount}</span>}
                  </div>
                  <div className="fix-act">
                    <button
                      type="button"
                      className="chip"
                      aria-expanded={open}
                      onClick={() => setWhy(open ? null : f.rule)}
                    >
                      Why
                    </button>
                    {f.apply && (
                      <button type="button" className="btn small" onClick={() => onApply(f)}>
                        Apply
                      </button>
                    )}
                    {f.action && (
                      <button type="button" className="btn small" onClick={() => onAction(f.action!)}>
                        {actionLabel(f.action)}
                      </button>
                    )}
                  </div>
                </div>
                <Expand open={open}>
                  <p className="fix-why">{f.detail}</p>
                </Expand>
              </li>
            );
          })}
        </ul>
      )}
      {(more > 0 || all) && findings.length > 4 && (
        <button type="button" className="link-btn more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show ${more} smaller ${more === 1 ? "fix" : "fixes"}`}
        </button>
      )}
    </>
  );
}
