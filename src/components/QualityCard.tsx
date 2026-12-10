import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { MeasureRun, ModelEstimate } from "../core/types";
import { fmtUSD, type QualityStatus } from "../core/card";
import { evidenceFor, type Evidence } from "./evidence";
import { Expand, Icon } from "./ui";

function Ring({ ev }: { ev: Evidence }) {
  const st = ev.kind === "none" ? null : ev.st;
  const n = st ? Math.max(1, st.total) : 4;
  const C = 2 * Math.PI * 56;
  const seg = C / n;
  const gap = n > 1 ? 8 : 0;
  const flags = ev.kind === "run" ? passList(ev.st) : [];
  const strokeOf = (i: number) =>
    ev.kind === "run"
      ? flags[i] === true
        ? "var(--good)"
        : flags[i] === false
          ? "var(--bad)"
          : "var(--g3)"
      : ev.kind === "stale"
        ? "var(--g2)"
        : ev.kind === "demo"
          ? "url(#ring-hatch)"
          : "var(--g3)";
  return (
    <div className="ring" aria-hidden="true">
      <svg viewBox="0 0 132 132">
        <defs>
          <pattern id="ring-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--fill)" />
            <rect width="2.5" height="6" fill="var(--ink-3)" />
          </pattern>
        </defs>
        {[...Array(n)].map((_, i) => {
          const stroke = strokeOf(i);
          return (
            <circle
              key={i}
              cx="66"
              cy="66"
              r="56"
              fill="none"
              strokeWidth="12"
              strokeLinecap={n > 1 ? "round" : "butt"}
              strokeDasharray={`${Math.max(0.1, seg - gap - (n > 1 ? 12 : 0))} ${C}`}
              strokeDashoffset={-(i * seg + gap / 2 + (n > 1 ? 6 : 0))}
              style={{ stroke }}
            />
          );
        })}
      </svg>
      <div className="ring-c">
        <b className="num">{st ? `${st.passed}/${st.total}` : "–"}</b>
        <span>{ev.kind === "none" ? "not run" : ev.kind === "stale" ? "old prompt" : ev.kind === "demo" ? "demo" : "passed"}</span>
      </div>
    </div>
  );
}

/** Passes first, then fails, then unreviewed: the ring is a tally, not an order. */
function passList(st: QualityStatus): (boolean | null)[] {
  return [
    ...Array(st.passed).fill(true),
    ...Array(st.failed).fill(false),
    ...Array(st.unreviewed).fill(null),
  ];
}

function summaryFor(ev: Evidence, name: string, stepUp: string | null): { sum: ReactNode; sup: string } {
  if (ev.kind === "none")
    return { sum: "Not tested yet.", sup: `Run a few real inputs through ${name} in your own AI tool. This page never calls a model.` };
  if (ev.kind === "stale")
    return { sum: "The last check is out of date.", sup: "The prompt or reply cap changed after it ran. It's not a pass and not a fail." };
  if (ev.kind === "demo") return { sum: "Demo replies only.", sup: "Not a measurement. The model stays untested." };
  const st = ev.st;
  if (st.state === "passed")
    return {
      sum: (
        <>
          {name} passed <b>{st.passed} of {st.total}</b>.
        </>
      ),
      sup: "Self-reported, on this prompt. It covers this check, not accuracy in general.",
    };
  if (st.state === "failed")
    return {
      sum: (
        <>
          {name} passed <b>{st.passed} of {st.total}</b>.
        </>
      ),
      sup: stepUp ? `It stays unverified. Try the step up, ${stepUp}.` : "It stays unverified.",
    };
  return {
    sum: (
      <>
        <b>{st.reviewed} of {st.total}</b> replies judged.
      </>
    ),
    sup: `Judge the other ${st.unreviewed} before this counts.`,
  };
}

/** Cost on a log scale against the share of your check each tested model
 *  passed. Untested and out-of-date models sit on a lane below the axis:
 *  cost is known for them, quality isn't. */
function Scatter({
  estimates,
  runs,
  fingerprint,
  shownId,
}: {
  estimates: ModelEstimate[];
  runs: MeasureRun[];
  fingerprint: string;
  shownId: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(300, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = W < 520;
  const H = narrow ? 300 : 320;
  const L = narrow ? 36 : 64;
  const R = 12;
  const T = 12;
  const B = 40;
  const plotB = H - B - 52;
  const laneY = plotB + 30;
  const costs = estimates.map((e) => e.costPerMonth.point).filter((v) => v > 0);
  const lo = Math.max(1e-6, Math.min(...costs) / 1.6);
  const hi = Math.max(...costs) * 1.6;
  const X = (v: number) => L + ((Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (W - L - R);
  const Y = (share: number) => plotB - (share / 1.15) * (plotB - T);
  const ticks: number[] = [];
  for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++)
    for (const m of [1, 3]) {
      const v = m * 10 ** p;
      if (v >= lo && v <= hi) ticks.push(v);
    }
  const pts = estimates.map((e) => {
    const ev = evidenceFor(runs, e.model.id, fingerprint);
    const share = ev.kind === "run" && ev.st.reviewed > 0 ? ev.st.passed / ev.st.total : null;
    return { e, ev, share, x: X(e.costPerMonth.point), y: share === null ? laneY : Y(share) };
  });
  const passers = pts.filter((p) => p.share === 1).sort((a, b) => a.e.costPerMonth.point - b.e.costPerMonth.point);
  const best = passers[0]?.e.model.id ?? null;
  const used: { x: number; y: number; w: number }[] = [];
  const order = [...pts].sort((a, b) => Number(b.e.model.id === best) - Number(a.e.model.id === best));
  const labels = new Map<string, { dx: number; dy: number; show: boolean }>();
  for (const p of order) {
    const lw = (p.e.model.displayName.length + 6) * 6.6;
    const lh = 15;
    const cands = [
      [-lw / 2, -12 - lh],
      [-lw / 2, 12],
      [12, -lh / 2],
      [-12 - lw, -lh / 2],
      [-lw / 2, -28 - lh],
    ];
    const hit = ([dx, dy]: number[]) => {
      const bx = p.x + dx;
      const by = p.y + dy;
      return (
        used.some((u) => bx < u.x + u.w && bx + lw > u.x && by < u.y + lh && by + lh > u.y) ||
        pts.some((q) => q !== p && q.x > bx - 8 && q.x < bx + lw + 8 && q.y > by - 8 && q.y < by + lh + 8) ||
        bx < L - 2 ||
        bx + lw > W - R + 2 ||
        by + lh > H - B + 4
      );
    };
    const spot = cands.find((c) => !hit(c));
    const [dx, dy] = spot ?? cands[0];
    if (spot) used.push({ x: p.x + dx, y: p.y + dy, w: lw });
    labels.set(p.e.model.id, { dx, dy, show: spot !== undefined });
  }
  const tested = pts.filter((p) => p.share !== null).length;

  return (
    <div className="qc">
      <p className="sum">
        {best ? (
          <>
            <b>{estimates.find((e) => e.model.id === best)!.model.displayName}</b> is the cheapest pass.
          </>
        ) : (
          "Nothing passed yet."
        )}
      </p>
      <p className="sup">
        {tested} of {estimates.length} models tested on this prompt. Up is better, right costs more.
      </p>
      <div className="plot" ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly cost against your check results for each model">
          <rect x={L} y={T} width={Math.max(0, X(Math.sqrt(lo * hi)) - L)} height={Y(1) - T + 14} rx="10" className="zone" />
          {ticks.map((v) => (
            <g key={v}>
              <line x1={X(v)} x2={X(v)} y1={T} y2={plotB} className="gl" />
              <text x={X(v)} y={H - 20} textAnchor="middle" className="tk">
                {fmtUSD(v)}
              </text>
            </g>
          ))}
          <text x={(L + W - R) / 2} y={H - 2} textAnchor="middle" className="tk">
            Monthly cost →
          </text>
          {[0, 0.25, 0.5, 0.75, 1].map((s) => (
            <g key={s}>
              <line x1={L} x2={W - R} y1={Y(s)} y2={Y(s)} className="gl" />
              <text x={L - 10} y={Y(s) + 4} textAnchor="end" className="tk">
                {Math.round(s * 100)}%
              </text>
            </g>
          ))}
          <line x1={L} x2={W - R} y1={Y(1)} y2={Y(1)} className="bar-line" />
          <line x1={L} x2={W - R} y1={laneY} y2={laneY} className="lane" />
          <text x={L - 10} y={laneY + 4} textAnchor="end" className="tk">
            {narrow ? "?" : "Untested"}
          </text>
          {pts.map((p) => {
            const isBest = p.e.model.id === best;
            const cls =
              p.share === null ? "untested" : isBest ? "best" : p.share === 1 ? "passed" : "missed";
            const lab = labels.get(p.e.model.id)!;
            return (
              <g key={p.e.model.id} className={`pt-g ${cls}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
                <line
                  x1={X(p.e.costPerMonth.low) - p.x}
                  x2={X(p.e.costPerMonth.high) - p.x}
                  y1={0}
                  y2={0}
                  className="wh"
                />
                {p.e.model.id === shownId && <circle r="14" className="halo" />}
                <circle r={isBest ? 8 : 7} className="m" />
                <text
                  className="lt"
                  style={{ transform: `translate(${lab.dx}px, ${lab.dy + 12}px)`, opacity: lab.show ? 1 : 0 }}
                >
                  {p.e.model.displayName} <tspan className="lv">{fmtUSD(p.e.costPerMonth.point)}</tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="legend">
        <span>
          <i className="sw zone" />
          Cheaper and passes
        </span>
        <span>
          <i className="sw dot best" />
          Cheapest pass
        </span>
        <span>
          <i className="sw dot passed" />
          Passed
        </span>
        <span>
          <i className="sw dot missed" />
          Missed some
        </span>
        <span>
          <i className="sw dot untested" />
          Not tested here
        </span>
      </div>
    </div>
  );
}

export function QualityCard({
  name,
  evidence,
  stepUp,
  estimates,
  runs,
  fingerprint,
  shownId,
  lab,
}: {
  name: string;
  evidence: Evidence;
  stepUp: string | null;
  estimates: ModelEstimate[];
  runs: MeasureRun[];
  fingerprint: string;
  shownId: string;
  /** The Quality Lab itself: describe, run in your own tool, paste back. */
  lab: ReactNode;
}) {
  const [labOpen, setLabOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const { sum, sup } = summaryFor(evidence, name, stepUp);
  const tested = new Set(runs.map((r) => r.modelId)).size;
  const cost = runs.reduce((s, r) => s + (r.source === "byo" ? r.totalCostUSD : 0), 0);

  return (
    <>
      <div className="hd">
        <span className="ti">
          <Icon name="flask" />
        </span>
        <h2 className="lb" id="quality-title">
          Quality
        </h2>
      </div>
      <div className="qtop">
        <Ring ev={evidence} />
        <div>
          <p className="sum" aria-live="polite">
            {sum}
          </p>
          <p className="sup">{sup}</p>
          <div className="qact">
            <button
              type="button"
              className={evidence.kind === "none" || evidence.kind === "stale" ? "btn primary" : "btn"}
              aria-expanded={labOpen}
              aria-controls="lab"
              onClick={() => setLabOpen(!labOpen)}
            >
              <Icon name={labOpen ? "caret-down" : "download-simple"} />
              {labOpen ? "Hide the check" : evidence.kind === "none" ? "Set up the check" : "Open the check"}
            </button>
            <span className="steps">
              Describe <Icon name="arrow-right" /> run it in your AI <Icon name="arrow-right" /> paste replies
            </span>
          </div>
          {cost > 0 && <p className="sup small num">About {fmtUSD(cost)} spent on your own account so far.</p>}
        </div>
      </div>
      <Expand open={labOpen} id="lab">
        <div className="lab-wrap">{lab}</div>
      </Expand>
      <button
        type="button"
        className="disc"
        aria-expanded={chartOpen}
        aria-controls="qc-chart"
        onClick={() => setChartOpen(!chartOpen)}
      >
        <span className="car">
          <Icon name="caret-down" />
        </span>
        Quality against cost
        <small>{tested ? `${tested} of ${estimates.length} tested` : "Test models to place them here"}</small>
      </button>
      <Expand open={chartOpen} id="qc-chart">
        {chartOpen && <Scatter estimates={estimates} runs={runs} fingerprint={fingerprint} shownId={shownId} />}
      </Expand>
    </>
  );
}
