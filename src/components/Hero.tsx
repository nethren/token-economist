import { useState, type ReactNode } from "react";
import type { ModelEstimate } from "../core/types";
import { THINKING_EXCLUDED, fmtUSD } from "../core/card";
import { Icon, Popover, Reel, Expand, Tip } from "./ui";
import type { evidenceBadge } from "./evidence";

type Badge = ReturnType<typeof evidenceBadge>;

/**
 * The answer as one sentence: your feature costs about this a month on this
 * model. The feature name and the model are slots you can change in place.
 * Under it, the likely range drawn from zero (so its width is the honest
 * uncertainty) with the overrun nothing caps yet shown as a hatched tail.
 */
export function Hero({
  featureName,
  setFeatureName,
  shown,
  estimates,
  recId,
  dir,
  onPick,
  badge,
  capped,
  excludesThinking,
  requestsPerMonth,
  kicker,
  nudge,
}: {
  featureName: string;
  setFeatureName: (s: string) => void;
  shown: ModelEstimate;
  estimates: ModelEstimate[];
  recId: string;
  dir: number;
  onPick: (id: string) => void;
  badge: Badge;
  /** A reply limit is set, so the worst case ends at a wall. */
  capped: boolean;
  excludesThinking: boolean;
  requestsPerMonth: number;
  kicker: ReactNode;
  /** The quiet line under the answer when the pick isn't the recommendation. */
  nudge: ReactNode | null;
}) {
  const [nameAnchor, setNameAnchor] = useState<HTMLButtonElement | null>(null);
  const [modelAnchor, setModelAnchor] = useState<HTMLButtonElement | null>(null);
  const band = shown.costPerMonth;
  const max = band.high * 1.52;
  const at = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  const name = featureName.trim();
  // "Your support chatbot", not "Your Support chatbot"; leave "API docs bot" alone.
  const inSentence =
    name.length > 1 && name[1] === name[1].toLowerCase() ? name[0].toLowerCase() + name.slice(1) : name;
  const byCost = [...estimates].sort((a, b) => a.costPerMonth.point - b.costPerMonth.point);

  return (
    <section className="c12 hero" id="result" aria-label="Estimate" tabIndex={-1}>
      <div className="kicker">{kicker}</div>
      <p className="sentence">
        {name ? "Your " : "This "}
        <button
          type="button"
          className="slot"
          aria-haspopup="dialog"
          aria-expanded={nameAnchor !== null}
          aria-label={name ? `Feature name: ${name}. Rename` : "Name this feature"}
          onClick={(e) => setNameAnchor(nameAnchor ? null : e.currentTarget)}
        >
          {inSentence || "feature"}
        </button>{" "}
        costs about{" "}
        <span className="cost num">
          <Reel text={fmtUSD(band.point)} dir={dir} /> a month
        </span>{" "}
        on{" "}
        <button
          type="button"
          className="slot mdl"
          aria-haspopup="dialog"
          aria-expanded={modelAnchor !== null}
          aria-label={`Model: ${shown.model.displayName}. Change`}
          onClick={(e) => setModelAnchor(modelAnchor ? null : e.currentTarget)}
        >
          <Reel text={shown.model.displayName} dir={dir} />
        </button>
        .
      </p>

      <div className="hero-foot">
        <div
          className={capped ? "hrange capped" : "hrange"}
          role="img"
          aria-label={`Likely ${fmtUSD(band.low)} to ${fmtUSD(band.high)} a month`}
        >
          <span className="r-track" />
          <span className="r-move" style={{ transform: `translateX(${at(band.low)})` }}>
            <span className="r-band" style={{ transform: `scaleX(${Math.max(0.004, (band.high - band.low) / max)})` }} />
          </span>
          <span className="r-move" style={{ transform: `translateX(${at(band.high)})` }}>
            <span className="r-tail" />
            <span className="r-wall" />
          </span>
          <span className="r-move" style={{ transform: `translateX(${at(band.point)})` }}>
            <span className="r-pt" />
          </span>
          <span className="r-lab num" style={{ left: 0 }}>
            $0
          </span>
          <span className="r-move lab" style={{ transform: `translateX(${at(band.low)})` }}>
            <span className="r-lab num c">
              <Reel text={fmtUSD(band.low)} dir={dir} />
            </span>
          </span>
          <span className="r-move lab" style={{ transform: `translateX(${at(band.high)})` }}>
            <span className="r-lab num c">
              <Reel text={fmtUSD(band.high)} dir={dir} />
            </span>
          </span>
        </div>
        <div className="facts">
          <a className={`badge ${badge.tone}`} href="#quality">
            <span className="ring-dot" aria-hidden="true" />
            {badge.long}
          </a>
          <Tip
            icon="users"
            title={`${requestsPerMonth.toLocaleString("en-US")} conversations a month`}
            label={`${compact(requestsPerMonth)} a month`}
          >
            About {Math.round(requestsPerMonth / 30).toLocaleString("en-US")} a day, at about{" "}
            {fmtUSD(shown.costPerConversation.point)} each.
          </Tip>
          <Tip icon="question" title="Why a range" label="Why a range">
            Reply length varies and each provider counts tokens differently, so the cost is a range. The bar
            starts at $0, so its width is the real uncertainty.
            {!capped && " The hatched tail is the overrun nothing caps yet: set a reply limit to end it."}
          </Tip>
          {excludesThinking && (
            <Tip className="chip warnchip" icon="warning-circle" title="Hidden thinking left out" label="Excludes thinking">
              {THINKING_EXCLUDED} <a href="#thinking">Add thinking tokens</a>
            </Tip>
          )}
        </div>
      </div>

      <Expand open={nudge !== null}>
        <p className="aside" role="status">
          {nudge}
        </p>
      </Expand>

      {nameAnchor && (
        <Popover anchor={nameAnchor} label="Feature name" onClose={() => setNameAnchor(null)}>
          <label className="pop-field">
            <b className="pop-title">Feature name</b>
            <input
              autoFocus
              maxLength={60}
              value={featureName}
              placeholder="e.g. Support ticket classifier"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setFeatureName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setNameAnchor(null);
                  nameAnchor.focus();
                }
              }}
            />
            <span className="pop-hint">Shown on the cost card and in the share link.</span>
          </label>
        </Popover>
      )}

      {modelAnchor && (
        <Popover anchor={modelAnchor} label="Show the cost on" onClose={() => setModelAnchor(null)} width={320}>
          <b className="pop-title">Show the cost on</b>
          <div className="mlist" role="radiogroup" aria-label="Model">
            {byCost.map((e) => (
              <button
                key={e.model.id}
                type="button"
                role="radio"
                aria-checked={e.model.id === shown.model.id}
                autoFocus={e.model.id === shown.model.id}
                onClick={() => {
                  onPick(e.model.id);
                  setModelAnchor(null);
                  modelAnchor.focus();
                }}
              >
                <span className="ck">
                  <Icon name="check" />
                </span>
                <span>
                  {e.model.displayName}
                  {e.model.id === recId && <small>Recommended</small>}
                </span>
                <span className="p num">{fmtUSD(e.costPerMonth.point)}</span>
              </button>
            ))}
          </div>
        </Popover>
      )}
    </section>
  );
}

function compact(n: number): string {
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString("en-US");
}
