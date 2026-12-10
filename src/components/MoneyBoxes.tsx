import { useState } from "react";
import type { CostBreakdown } from "../core/types";
import { BREAKDOWN_LABELS, fmtUSD } from "../core/card";
import { Expand, Icon, Reel } from "./ui";

/** Short names for the boxes, and the verb each takes in the summary line.
 *  The long names and explanations stay in BREAKDOWN_LABELS, shared with the
 *  card. Tone is fixed per driver, never per rank, so a box keeps its colour
 *  when the shares change. */
const SHORT: Record<keyof CostBreakdown, { name: string; verb: string; tone: number }> = {
  output: { name: "Replies", verb: "are", tone: 1 },
  reasoning: { name: "Thinking", verb: "is", tone: 2 },
  userAndHistory: { name: "History", verb: "is", tone: 3 },
  tools: { name: "Tools and data", verb: "are", tone: 4 },
  prefix: { name: "Your prompt", verb: "is", tone: 5 },
};

/**
 * Where the month's cost goes, drawn as areas: the biggest driver on the
 * left at full height, the rest stacked beside it, each sized by its share.
 * Tap a box for what it is and what moves it.
 */
export function MoneyBoxes({
  breakdown,
  monthly,
  dir,
}: {
  breakdown: CostBreakdown;
  monthly: number;
  /** Direction the shown model's price moved, for the reels. */
  dir: number;
}) {
  const [open, setOpen] = useState<keyof CostBreakdown | null>(null);
  const total = BREAKDOWN_LABELS.reduce((s, x) => s + breakdown[x.key], 0);
  const parts = BREAKDOWN_LABELS.map((x) => ({ ...x, share: total > 0 ? breakdown[x.key] / total : 0 }))
    .filter((x) => x.share > 0.004)
    .sort((a, b) => b.share - a.share);
  if (parts.length === 0) return null;
  const [first, ...rest] = parts;
  const restTotal = rest.reduce((s, x) => s + x.share, 0);
  const lead = SHORT[first.key];
  const openPart = parts.find((p) => p.key === open);

  return (
    <>
      <p className="sum">
        {lead.name} {lead.verb}{" "}
        <b className="num">
          <Reel text={`${Math.round(first.share * 100)}%`} dir={dir} />
        </b>{" "}
        of it.
      </p>
      <p className="sup num">
        {fmtUSD(monthly * first.share)} of {fmtUSD(monthly)} a month. Tap a box for why.
      </p>
      <div
        className="boxes body num"
        style={{
          gridTemplateColumns: rest.length ? `${first.share}fr ${restTotal}fr` : "1fr",
          gridTemplateRows: rest.length ? rest.map((x) => `${x.share / restTotal}fr`).join(" ") : "1fr",
        }}
      >
        {parts.map((p, i) => {
          const s = SHORT[p.key];
          const small = i > 0 && p.share < 0.09;
          return (
            <button
              key={p.key}
              type="button"
              className={`box t${s.tone}${small ? " small" : ""}`}
              style={i === 0 && rest.length ? { gridRow: `1 / span ${rest.length}` } : { gridColumn: rest.length ? 2 : 1 }}
              aria-pressed={open === p.key}
              aria-label={`${s.name}: ${Math.round(p.share * 100)} percent, ${fmtUSD(monthly * p.share)} a month`}
              onClick={() => setOpen(open === p.key ? null : p.key)}
            >
              <span className="box-k">
                {s.name} {Math.round(p.share * 100)}%
              </span>
              <span className="box-v">
                <Reel text={fmtUSD(monthly * p.share)} dir={dir} />
              </span>
            </button>
          );
        })}
      </div>
      <Expand open={openPart !== undefined}>
        <p className="note">
          <Icon name="info" />
          <span>
            {openPart && (
              <>
                <b>{SHORT[openPart.key].name}:</b> {openPart.explain}.
              </>
            )}
          </span>
        </p>
      </Expand>
    </>
  );
}
