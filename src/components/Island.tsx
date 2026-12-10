import type { ReactNode } from "react";
import { fmtUSD } from "../core/card";
import type { ModelEstimate } from "../core/types";
import { Icon, Reel, Tip } from "./ui";
import type { evidenceBadge } from "./evidence";

/**
 * The floating island at the top. It grows to carry the answer once the
 * headline scrolls away, and stays grown, with an amber segment, while the
 * headline shows a model that isn't the recommendation. Tapping that segment
 * switches back.
 */
export function Island({
  shown,
  away,
  notOptimal,
  saving,
  onSwitchBack,
  badge,
  dir,
  mark,
  themeToggle,
  repoUrl,
}: {
  shown: ModelEstimate | null;
  away: boolean;
  notOptimal: boolean;
  saving: number;
  onSwitchBack: () => void;
  badge: ReturnType<typeof evidenceBadge> | null;
  dir: number;
  mark: ReactNode;
  themeToggle: ReactNode;
  repoUrl: string;
}) {
  const grown = shown !== null && (away || notOptimal);
  return (
    <header className={`island${grown ? " away" : ""}${notOptimal ? " warn" : ""}`}>
      <div className="wwrap">
        <div>
          <a className="word" href="#top" aria-label="Token Economist, back to top">
            {mark}
            <span>
              Token <b>Economist</b>
            </span>
          </a>
        </div>
      </div>
      <div className="pinwrap" inert={!grown}>
        <div>
          {shown && (
            <a className="pin num" href="#result">
              <Reel text={shown.model.displayName} dir={dir} />
              <b>
                <Reel text={`${fmtUSD(shown.costPerMonth.point)}/mo`} dir={dir} />
              </b>
              {badge && !notOptimal && <span className={`badge sm ${badge.tone}`}>{badge.short}</span>}
            </a>
          )}
        </div>
      </div>
      <div className="altwrap" inert={!notOptimal}>
        <div>
          <button
            type="button"
            className="alt"
            onClick={onSwitchBack}
            aria-label={`Not the optimal model. Switch to the recommendation and save ${fmtUSD(saving)} a month`}
          >
            <Icon name="warning-circle" />
            <span>Not optimal</span>
            <span className="alt-save num">
              · Save <Reel text={fmtUSD(saving)} dir={-dir} />
              /mo
            </span>
          </button>
        </div>
      </div>
      <nav className="island-nav" aria-label="Site">
        <a className="ib txt" href="#how">
          How it works
        </a>
        <Tip className="ib" title="Works offline, no API key" label={<Icon name="wifi-slash" label="Privacy" />}>
          Your prompt is counted and priced on this page and never uploaded. This app never calls a model and
          holds no API key: you run the quality check in your own AI tool.
        </Tip>
        <a className="ib" href={repoUrl} target="_blank" rel="noopener noreferrer" aria-label="Code on GitHub">
          <Icon name="arrow-up-right" />
        </a>
        {themeToggle}
      </nav>
    </header>
  );
}
