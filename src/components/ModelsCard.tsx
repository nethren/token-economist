import { useState, type ReactNode } from "react";
import type { CostBreakdown, ModelEstimate } from "../core/types";
import type { Recommendation } from "../core/card";
import { BREAKDOWN_LABELS, fmtUSD } from "../core/card";
import { listPriceNote, pricingNotes, retirementNote } from "../core/models";
import { ModelTable } from "./ModelTable";
import { Expand, Icon, Segmented, Tip } from "./ui";

const TODAY = new Date().toISOString().slice(0, 10);

/** Same tone per driver as the money boxes. */
const TONE: Record<keyof CostBreakdown, number> = { output: 1, reasoning: 2, userAndHistory: 3, tools: 4, prefix: 5 };
const LEGEND: Record<keyof CostBreakdown, string> = {
  output: "Replies",
  reasoning: "Thinking",
  userAndHistory: "History",
  tools: "Tools and data",
  prefix: "Your prompt",
};
const TIER_BARS = { economy: 1, workhorse: 2, frontier: 3 } as const;
const TAG: Record<string, string> = { "start here": "Start here", "balanced step up": "Balanced", "safest step up": "Safest" };

/** A round scale end and four or five ticks under it. */
function scaleFor(max: number) {
  // The finest round step that still needs no more than six ticks, so the
  // scale ends close to the most expensive model instead of far past it.
  const mag = 10 ** Math.floor(Math.log10(max / 6));
  const step =
    [1, 2, 2.5, 5, 10, 20, 25, 50].map((m) => m * mag).find((s) => Math.ceil(max / s) <= 6) ?? 100 * mag;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= end + 1e-9; v += step) ticks.push(v);
  return { end, ticks };
}

function Tier({ tier }: { tier: keyof typeof TIER_BARS }) {
  return (
    <span className="tier" title={`${tier} tier`} aria-hidden="true">
      {[1, 2, 3].map((k) => (
        <span key={k} className={k <= TIER_BARS[tier] ? "on" : ""} />
      ))}
    </span>
  );
}

/**
 * Every model on the same usage, cheapest first, on one linear dollar scale.
 * Prices only: why the pick was made is visible in the bars, the multiples
 * and the shortlist tags; quality lives with the check, not here.
 */
export function ModelsCard({
  estimates,
  recommendation,
  shownId,
  onShow,
  requestsPerMonth,
  priceNote,
}: {
  estimates: ModelEstimate[];
  recommendation: Recommendation;
  /** The model the headline shows (the pick, or the recommendation). */
  shownId: string;
  onShow: (id: string) => void;
  requestsPerMonth: number;
  priceNote: ReactNode;
}) {
  const [unit, setUnit] = useState<"month" | "chat">("month");
  const [openId, setOpenId] = useState<string | null>(null);
  const [table, setTable] = useState(false);
  const rec = recommendation.estimate;
  const byCost = [...estimates].sort((a, b) => a.costPerMonth.point - b.costPerMonth.point);
  const { end, ticks } = scaleFor(Math.max(...estimates.map((e) => e.costPerMonth.high)));
  const tagOf = (id: string) => recommendation.shortlist.find((s) => s.estimate.model.id === id)?.label;
  const per = (v: number) => (unit === "month" ? v : v / Math.max(1, requestsPerMonth));
  const money = (v: number) => fmtUSD(per(v));
  const stepUp = recommendation.stepUp;

  return (
    <>
      <div className="hd">
        <span className="ti">
          <Icon name="chat-circle-text" />
        </span>
        <h2 className="lb" id="h-models">
          Models
        </h2>
        <span className="end">
          <Segmented
            label="Show cost"
            value={unit}
            onChange={setUnit}
            options={[
              { value: "month", label: "Month" },
              { value: "chat", label: "Conversation" },
            ]}
          />
          <button type="button" className="chip hide-sm" aria-expanded={table} onClick={() => setTable(!table)}>
            Table
          </button>
          <Tip className="info" title="How the pick works" label={<Icon name="info" label="How the pick works" />}>
            Start here is the cheapest model for your usage. Balanced and Safest are the first models, in price
            order, from each higher tier. None of these says anything about quality: that's what the check below
            is for.
          </Tip>
        </span>
      </div>
      <p className="sum">
        <b>{rec.model.displayName}</b> is cheapest of {estimates.length}.
      </p>
      {stepUp && (
        <p className="sup">
          One tier up, {stepUp.model.displayName} costs{" "}
          {(stepUp.costPerMonth.point / rec.costPerMonth.point).toFixed(stepUp.costPerMonth.point / rec.costPerMonth.point >= 10 ? 0 : 1)}× more.
        </p>
      )}

      <div className="pc body" role="list">
        {byCost.map((e) => {
          const id = e.model.id;
          const isRec = id === rec.model.id;
          const isShown = id === shownId;
          const open = openId === id;
          const tag = tagOf(id);
          const b = e.breakdown;
          const sum = BREAKDOWN_LABELS.reduce((s, x) => s + b[x.key], 0);
          const parts = BREAKDOWN_LABELS.filter((x) => b[x.key] > 0)
            .map((x) => ({ key: x.key, share: sum > 0 ? b[x.key] / sum : 0 }))
            .sort((x, y) => TONE[x.key] - TONE[y.key]);
          const times = e.costPerMonth.point / rec.costPerMonth.point;
          const retiring = e.model.retiresOn ? retirementNote(e.model, TODAY) : null;
          const notes = [listPriceNote(e.model), ...pricingNotes(e.model, TODAY)].filter(Boolean) as string[];
          return (
            <div role="listitem" key={id}>
              <button
                type="button"
                className={`prow pr${isRec ? " rec" : ""}${isShown && !isRec ? " shown" : ""}`}
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : id)}
                aria-label={`${e.model.displayName}, ${money(e.costPerMonth.point)} ${unit === "month" ? "a month" : "a conversation"}, ${times.toFixed(1)} times the cheapest`}
              >
                <span className="pn">
                  <Tier tier={e.model.tier} />
                  <span className="pn-name">{e.model.displayName}</span>
                  {tag && <span className={`tag${tag === "start here" ? " start" : ""}`}>{TAG[tag]}</span>}
                  {isShown && !isRec && <span className="tag shown">In headline</span>}
                  {e.exceedsContext && <span className="tag bad">Too long</span>}
                  {retiring && <span className="tag bad">Retiring</span>}
                </span>
                <span className="ptrack" aria-hidden="true">
                  <span className="pt-grid" style={{ backgroundSize: `${(100 * ticks[1]) / end}% 100%` }} />
                  <span className="pbar" style={{ width: `${(100 * e.costPerMonth.point) / end}%` }}>
                    {parts.map((p) => (
                      <span key={p.key} className={`s${TONE[p.key]}`} style={{ flexGrow: p.share }} />
                    ))}
                  </span>
                  <span
                    className="pwh"
                    style={{
                      left: `${(100 * e.costPerMonth.low) / end}%`,
                      width: `${(100 * (e.costPerMonth.high - e.costPerMonth.low)) / end}%`,
                    }}
                  />
                </span>
                <span className="pv num">{money(e.costPerMonth.point)}</span>
                <span className="px num">{isRec ? "1×" : `${times.toFixed(times >= 10 ? 0 : 1)}×`}</span>
              </button>
              <Expand open={open}>
                <div className="pdet num">
                  <span>
                    Likely range<b>{money(e.costPerMonth.low)} to {money(e.costPerMonth.high)}</b>
                  </span>
                  <span>
                    Per 1M tokens in / out
                    <b>
                      ${e.model.inputPerMTok} / ${e.model.outputPerMTok}
                    </b>
                  </span>
                  <span>
                    {isRec ? "Rank" : "Over start here"}
                    <b>{isRec ? "Cheapest" : `+${money(e.costPerMonth.point - rec.costPerMonth.point)}`}</b>
                  </span>
                  {!isShown && (
                    <button type="button" className="btn small ghost" onClick={() => onShow(id)}>
                      Show in headline
                    </button>
                  )}
                  {(retiring || notes.length > 0 || e.exceedsContext) && (
                    <span className="pdet-notes">
                      {[retiring, e.exceedsContext ? "A conversation runs past this model's context window." : null, ...notes]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </div>
              </Expand>
            </div>
          );
        })}
      </div>
      <div className="prow axrow" aria-hidden="true">
        <span />
        <span className="ax num">
          {ticks.map((v, i) => (
            <span
              key={v}
              className={i % 2 && ticks.length > 5 ? "odd" : ""}
              style={{ left: `${(100 * v) / end}%` }}
            >
              {fmtUSD(per(v))}
            </span>
          ))}
        </span>
        <span />
        <span />
      </div>
      <div className="legend">
        {BREAKDOWN_LABELS.filter((x) => estimates.some((e) => e.breakdown[x.key] > 0))
          .sort((x, y) => TONE[x.key] - TONE[y.key])
          .map((x) => (
            <span key={x.key}>
              <i className={`sw s${TONE[x.key]}`} />
              {LEGEND[x.key]}
            </span>
          ))}
        <span>
          <i className="sw range" />
          Likely range
        </span>
        <span>
          <Tier tier="economy" />
          Economy
        </span>
        <span>
          <Tier tier="workhorse" />
          Workhorse
        </span>
        <span>
          <Tier tier="frontier" />
          Frontier
        </span>
      </div>
      <Expand open={table}>
        <div className="table-scroll">
          <ModelTable estimates={estimates} recommendation={recommendation} tableOnly />
        </div>
      </Expand>
      <div className="stamp">
        <Icon name="clock-counter-clockwise" />
        <span>{priceNote}</span>
      </div>
    </>
  );
}
