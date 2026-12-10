import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "./App.css";
import { MODELS, fmtTier, listPriceNote, modelCountWord, pricesOn } from "./core/models";
import { autoLoadPrices, fetchLivePrices, rememberPrices, PRICE_SOURCE_NAME } from "./core/livePrices";
import { countBaseTokens, wordsFromTokens } from "./core/tokenizer";
import { estimateAll } from "./core/estimate";
import { lintPrompt } from "./core/lint";
import { fmtUSD, recommend, renderCard } from "./core/card";
import { runFingerprint } from "./core/measure";
import {
  DEFAULT_ASSUMPTIONS,
  type LintAction,
  type LintFinding,
  type MeasureRun,
  type ScaleAssumptions,
} from "./core/types";
import { QualityLab } from "./components/QualityLab";
import { PRESETS, type FeaturePreset } from "./core/presets";
import { decodeShareState, encodeShareState } from "./core/share";
import { Hero } from "./components/Hero";
import { Island } from "./components/Island";
import { MoneyBoxes } from "./components/MoneyBoxes";
import { ModelsCard } from "./components/ModelsCard";
import { FixesCard } from "./components/FixesCard";
import { UsageCard } from "./components/UsageCard";
import { QualityCard } from "./components/QualityCard";
import { evidenceBadge, evidenceFor } from "./components/evidence";
import { Icon, Segmented } from "./components/ui";

/** The registry as priced today: an announced price change applies from its
 *  date (D39). Everything downstream, including the list check, starts here. */
const TODAY = new Date().toISOString().slice(0, 10);
const PRICED_MODELS = pricesOn(MODELS, TODAY);

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** State restored from a shared permalink, if the URL carries one. */
const RESTORED = typeof window !== "undefined" ? decodeShareState(window.location.hash) : null;

/** What a first visit opens on: a worked example, labelled as one, so the
 *  answer is on screen before anyone has to type (DECISIONS.md D30). */
const FIRST_EXAMPLE = PRESETS.find((p) => p.id === "support-bot") ?? PRESETS[0];

const REPO_URL = "https://github.com/nethren/token-economist";
const PORTFOLIO_URL = "https://nethren.com/";

type Theme = "light" | "dark";
/** Holds only a theme the visitor picked with the toggle. Until then the page
 *  follows the system, live. (The old key, "token-econ.theme", was written on
 *  every first visit, so it cannot tell a choice from a default; D31.) */
const THEME_KEY = "token-econ.theme-choice";

function savedTheme(): Theme | null {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : null;
  } catch {
    return null;
  }
}

function initialTheme(): Theme {
  if (typeof document !== "undefined") {
    // public/theme.js has already resolved storage and the OS preference.
    const set = document.documentElement.getAttribute("data-theme");
    if (set === "light" || set === "dark") return set;
  }
  return "light";
}

type LabSeed = FeaturePreset["check"] | null;
type Snapshot = {
  featureName: string;
  prompt: string;
  assumptions: ScaleAssumptions;
  labSeed: LabSeed;
};

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 28 28" aria-hidden="true">
      <rect x="1" y="1" width="26" height="26" rx="7" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.3" />
      <path d="M7 10.75 q3.5 -2.5 7 0 t7 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
      <path d="M7 17.25 q3.5 -2.5 7 0 t7 0" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const dark = theme === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button type="button" className="ib" onClick={onToggle} aria-label={label} title={label}>
      {dark ? (
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="10" cy="10" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M15.7 4.3l-1.4 1.4M5.7 14.3l-1.4 1.4" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path
            d="M16 11.5A6.5 6.5 0 0 1 8.5 4a6.5 6.5 0 1 0 7.5 7.5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}

function ExternalIcon() {
  return (
    <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <path d="M4.5 2.5h5v5M9.5 2.5 3 9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function App() {
  const [featureName, setFeatureName] = useState(RESTORED?.featureName ?? FIRST_EXAMPLE.featureName);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [formSeq, setFormSeq] = useState(0);
  const [prompt, setPrompt] = useState(RESTORED?.prompt ?? FIRST_EXAMPLE.prompt);
  const [assumptions, setAssumptions] = useState<ScaleAssumptions>(
    RESTORED?.assumptions ?? FIRST_EXAMPLE.assumptions,
  );
  const [runs, setRuns] = useState<MeasureRun[]>([]);
  // The quality check's starting inputs follow the loaded example; a shared
  // link or a blank start begins with none.
  const [labSeed, setLabSeed] = useState<LabSeed>(RESTORED ? null : FIRST_EXAMPLE.check);
  // Lives here rather than inside the Lab because it is part of the
  // configuration a quality result is valid for.
  const [labMaxTokens, setLabMaxTokens] = useState(300);
  // The model the headline shows when the author picked one other than the
  // recommendation (D42). A shared link carries it.
  const [pickedId, setPickedId] = useState<string | null>(RESTORED?.referenceId ?? null);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [models, setModels] = useState(PRICED_MODELS);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [toast, setToast] = useState<{ id: number; text: string; undo?: Snapshot } | null>(null);
  const [away, setAway] = useState(false);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [priceStatus, setPriceStatus] = useState<
    | { kind: "loading" }
    | { kind: "snapshot"; note?: string }
    | { kind: "live"; fetchedAt: string; updated: string[]; missing: string[]; via: "network" | "cache" }
    | { kind: "error"; message: string }
  >({ kind: "loading" });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Follow the system (e.g. an evening switch to dark) until the visitor
  // makes a choice of their own with the toggle.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => {
      if (savedTheme() === null) setTheme(mq.matches ? "dark" : "light");
    };
    mq.addEventListener("change", follow);
    return () => mq.removeEventListener("change", follow);
  }, []);

  // No page-load motion: transitions are held until the first state has
  // painted, so nothing animates in from its defaults.
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => document.documentElement.classList.remove("preload")),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* private mode: the toggle still works for this session */
    }
    setTheme(next);
  };

  // Check prices without user action: on load, check against the cached
  // public list (≤6h old) or fetch it; offline falls back to the last known
  // list, then the bundled prices alone. Never touches the prompt.
  useEffect(() => {
    let cancelled = false;
    autoLoadPrices(PRICED_MODELS, localStorage).then((r) => {
      if (cancelled) return;
      if (r === null) {
        setPriceStatus({ kind: "snapshot", note: "couldn't reach the public price list" });
      } else {
        setModels(r.models);
        setPriceStatus({
          kind: "live",
          fetchedAt: r.fetchedAt,
          updated: r.updated,
          missing: r.missing,
          via: r.via,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const deferredPrompt = useDeferredValue(prompt);
  const hasPrompt = deferredPrompt.trim().length > 0;
  const set = <K extends keyof ScaleAssumptions>(k: K, v: ScaleAssumptions[K]) =>
    setAssumptions((a) => ({ ...a, [k]: v }));

  const baseTokens = useMemo(() => countBaseTokens(deferredPrompt), [deferredPrompt]);

  const estimates = useMemo(
    () => estimateAll(deferredPrompt, assumptions, models),
    [deferredPrompt, assumptions, models],
  );

  // A quality result only describes the prompt and reply cap it was measured
  // against. Runs are checked against this, so editing the prompt retires the
  // evidence instead of letting it certify something it never saw.
  const fingerprint = useMemo(
    () => runFingerprint(deferredPrompt, labMaxTokens),
    [deferredPrompt, labMaxTokens],
  );

  const recommendation = useMemo(
    () => recommend(estimates, runs, fingerprint),
    [estimates, runs, fingerprint],
  );

  // Savings are priced against the model the tool actually recommends — the
  // number the user will pay — instead of asking them to pick a reference.
  const referenceModel = recommendation?.estimate.model ?? models[0];

  const findings = useMemo(
    () => lintPrompt(deferredPrompt, assumptions, referenceModel, models),
    [deferredPrompt, assumptions, referenceModel, models],
  );

  // What the headline shows: the author's pick when there is one, otherwise
  // the recommendation.
  const recEstimate = recommendation?.estimate ?? null;
  const pickedEstimate =
    pickedId && recEstimate && pickedId !== recEstimate.model.id
      ? (estimates.find((e) => e.model.id === pickedId) ?? null)
      : null;
  const shown = pickedEstimate ?? recEstimate;

  // Which way the shown price moved, so the reels roll the right way.
  const lastPoint = useRef<number | null>(null);
  const dirRef = useRef(0);
  const point = shown?.costPerMonth.point ?? null;
  if (point !== lastPoint.current) {
    dirRef.current = lastPoint.current === null || point === null ? 0 : point > lastPoint.current ? 1 : -1;
    lastPoint.current = point;
  }
  const dir = dirRef.current;

  const card = useMemo(
    () =>
      renderCard({
        featureName,
        prompt: deferredPrompt,
        estimates,
        assumptions,
        findings,
        runs,
        recommendation,
        currentFingerprint: fingerprint,
        picked: pickedEstimate,
      }),
    [featureName, deferredPrompt, estimates, assumptions, findings, runs, recommendation, fingerprint, pickedEstimate],
  );

  // The island carries the answer once the headline sentence scrolls away.
  const hasAnswer = recEstimate !== null;
  useEffect(() => {
    const el = document.querySelector("#result .sentence");
    if (!el) {
      setAway(false);
      return;
    }
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { rootMargin: "-80px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasPrompt, hasAnswer]);

  const activeExample = PRESETS.find((p) => p.prompt === prompt) ?? null;

  const snapshot = (): Snapshot => ({ featureName, prompt, assumptions, labSeed });

  const restore = (s: Snapshot) => {
    setFeatureName(s.featureName);
    setPrompt(s.prompt);
    setAssumptions(s.assumptions);
    setLabSeed(s.labSeed);
    setFormSeq((n) => n + 1);
    setToast(null);
  };

  const offerUndo = (text: string, before: Snapshot) => setToast({ id: Date.now(), text, undo: before });

  const applyFix = (f: LintFinding) => {
    if (!f.apply) return;
    const before = snapshot();
    setPrompt(f.apply(prompt));
    offerUndo(`Applied “${f.title}” to your prompt.`, before);
  };

  const applyAction = (action: LintAction) => {
    // Both of these live in the advanced panel. Changing a control the user
    // cannot see would look like the number moved on its own, so open it.
    setAdvancedOpen(true);
    const before = snapshot();
    switch (action.kind) {
      case "enable-caching":
        set("useCaching", true);
        offerUndo("Turned on prompt caching.", before);
        break;
      case "set-output-cap":
        set("maxOutputTokens", action.tokens);
        offerUndo(`Capped replies at ${action.tokens} tokens.`, before);
        break;
    }
  };

  const applyPreset = (p: FeaturePreset) => {
    // Switching between examples loses nothing; replacing the user's own
    // prompt does, so that one is offered back.
    const ownWork = prompt.trim() !== "" && !PRESETS.some((x) => x.prompt === prompt);
    const before = snapshot();
    setFeatureName(p.featureName);
    setPrompt(p.prompt);
    setAssumptions(p.assumptions);
    setLabSeed(p.check);
    setPickedId(null);
    // Remounts the size controls, so a template's values show as the named
    // size they are rather than staying in whichever entry mode was open.
    setFormSeq((n) => n + 1);
    if (ownWork) offerUndo(`Loaded the ${p.name.toLowerCase()} example in place of your prompt.`, before);
  };

  const startBlank = () => {
    const before = snapshot();
    setFeatureName("");
    setPrompt("");
    setAssumptions(DEFAULT_ASSUMPTIONS);
    setLabSeed(null);
    setPickedId(null);
    setFormSeq((n) => n + 1);
    offerUndo("Cleared the example.", before);
    promptRef.current?.focus();
  };

  /** Manual force-refresh (skips the cache). Downloads a public price
   *  table; the prompt never leaves the tab — the deterministic engine just
   *  receives an updated model registry as input. */
  const updatePrices = async () => {
    setPriceStatus({ kind: "loading" });
    try {
      const r = await fetchLivePrices(PRICED_MODELS);
      rememberPrices(localStorage, r, Date.now());
      setModels(r.models);
      setPriceStatus({
        kind: "live",
        fetchedAt: r.fetchedAt,
        updated: r.updated,
        missing: r.missing,
        via: "network",
      });
    } catch (err) {
      setPriceStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "could not reach the price list",
      });
    }
  };

  const copyCard = async () => {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(card);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError("Copy was blocked. Select the card text above and copy it from there.");
    }
  };

  /** Put the whole decision in the URL fragment (never sent to any server)
   *  and copy it — a decision someone can open, not just read. */
  const copyShareLink = async () => {
    const hash = encodeShareState({
      featureName,
      prompt,
      assumptions,
      referenceId: (shown?.model ?? referenceModel).id,
    });
    history.replaceState(null, "", `#${hash}`);
    setCopyError("");
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${hash}`);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      setCopyError("Copy was blocked. The share link is now in your address bar; copy it from there. It includes your prompt.");
    }
  };

  const pick = (id: string) => setPickedId(recEstimate && id === recEstimate.model.id ? null : id);

  const evidence = shown ? evidenceFor(runs, shown.model.id, fingerprint) : null;
  const badge = evidence ? evidenceBadge(evidence) : null;
  const recEvidence = recEstimate ? evidenceFor(runs, recEstimate.model.id, fingerprint) : null;
  const recFailed = recEvidence?.kind === "run" && recEvidence.st.state === "failed";
  // Off the recommendation, and the recommendation hasn't failed its check:
  // the page nudges back (D42). After a failed check, stepping up is right.
  const notOptimal = pickedEstimate !== null && recEstimate !== null && !recFailed;
  const saving = notOptimal ? pickedEstimate.costPerMonth.point - recEstimate.costPerMonth.point : 0;

  let nudge: ReactNode = null;
  if (notOptimal) {
    const recName = recEstimate.model.displayName;
    const pickEv = evidenceFor(runs, pickedEstimate.model.id, fingerprint);
    const recPassed = recEvidence?.kind === "run" && recEvidence.st.state === "passed";
    const pickPassed = pickEv.kind === "run" && pickEv.st.state === "passed";
    const times = pickedEstimate.costPerMonth.point / recEstimate.costPerMonth.point;
    const lead = (
      <b>
        {recName} is {fmtUSD(saving)} a month cheaper
      </b>
    );
    nudge = (
      <>
        {recPassed && pickPassed ? (
          <>Both passed your check, but {lead}.</>
        ) : recPassed ? (
          <>{lead} and passed your check.</>
        ) : (
          <>
            {lead} for the same usage. Test it before paying {times.toFixed(times >= 10 ? 0 : 1)}× more.
          </>
        )}{" "}
        <button type="button" className="back" onClick={() => setPickedId(null)}>
          Switch back
        </button>
      </>
    );
  }

  const priceNote = (
    <>
      {priceStatus.kind === "loading" && "Checking prices against a public list…"}
      {priceStatus.kind === "snapshot" &&
        `Using the providers' published prices${priceStatus.note ? ` (${priceStatus.note})` : ""}.`}
      {priceStatus.kind === "live" && (
        <>
          Providers' published prices, checked against {PRICE_SOURCE_NAME} on {priceStatus.fetchedAt}
          {priceStatus.via === "cache" ? " (cached)" : ""}.
          {models
            .filter((m) => m.priceSource !== "live" && listPriceNote(m) !== null)
            .map((m) => ` ${m.displayName}: the list shows ${fmtTier(m.listPrice!)}, so the provider's ${fmtTier(m)} is used.`)}
          {priceStatus.updated.length > 0 &&
            ` Using the list's price for ${priceStatus.updated.join(", ")}: our copy of the provider's price is out of date.`}
          {priceStatus.missing.length > 0 && ` Not on the list: ${priceStatus.missing.join(", ")}.`}
        </>
      )}
      {priceStatus.kind === "error" && `Price refresh failed (${priceStatus.message}). Using the last known prices.`}{" "}
      <button
        type="button"
        className="link-btn"
        onClick={updatePrices}
        disabled={priceStatus.kind === "loading"}
        title={`Downloads today's public price list from ${PRICE_SOURCE_NAME} and checks the prices against it. Your prompt is never sent.`}
      >
        Check again
      </button>
    </>
  );

  const kicker = RESTORED?.referenceNote ? (
    <>
      <Icon name="link" />
      <span>{RESTORED.referenceNote}</span>
    </>
  ) : activeExample ? (
    <>
      <Icon name="flask" />
      <span>
        Example: {activeExample.name.toLowerCase()}.{activeExample.draftNote ? ` ${activeExample.draftNote}` : ""}
      </span>
      <button type="button" className="link-btn" onClick={startBlank}>
        Start blank
      </button>
    </>
  ) : (
    <>
      <Icon name="lock-simple" />
      <span>Worked out on this device. Your prompt never leaves it.</span>
    </>
  );

  const examples = (
    <Segmented
      label="Examples"
      className="examples"
      value={activeExample?.id ?? null}
      onChange={(id) => {
        const p = PRESETS.find((x) => x.id === id);
        if (p) applyPreset(p);
      }}
      options={PRESETS.map((p) => ({ value: p.id, label: p.name, title: p.blurb }))}
    />
  );

  return (
    <div className="app" id="top">
      <a className="skip-link" href="#result">
        Skip to the estimate
      </a>

      <Island
        shown={hasPrompt ? shown : null}
        away={away}
        notOptimal={notOptimal}
        saving={saving}
        onSwitchBack={() => setPickedId(null)}
        badge={badge}
        dir={dir}
        mark={<Mark />}
        themeToggle={<ThemeToggle theme={theme} onToggle={toggleTheme} />}
        repoUrl={REPO_URL}
      />

      <main className="grid">
        {hasPrompt && shown && recommendation && badge ? (
          <Hero
            featureName={featureName}
            setFeatureName={setFeatureName}
            shown={shown}
            estimates={estimates}
            recId={recommendation.estimate.model.id}
            dir={dir}
            onPick={pick}
            badge={badge}
            capped={assumptions.maxOutputTokens != null}
            excludesThinking={assumptions.reasoningTokensPerTurn === 0}
            requestsPerMonth={assumptions.requestsPerMonth}
            kicker={kicker}
            nudge={nudge}
          />
        ) : (
          <section className="c12 hero empty" id="result" aria-labelledby="intro-title" tabIndex={-1}>
            <h1 id="intro-title" className="sentence">
              {hasPrompt ? "No model fits these numbers." : "What will this AI feature cost to run?"}
            </h1>
            <p className="hero-lede">
              {hasPrompt
                ? "A conversation runs past every model's context window. Lower the turns, the message size or the tool payloads."
                : `Paste the prompt you plan to ship and a rough idea of usage. You get a monthly cost range on ${modelCountWord()} models, what drives it, and what to cut. Your prompt never leaves this page.`}
            </p>
            {!hasPrompt && <div className="hero-examples">{examples}</div>}
          </section>
        )}

        <ul className="c12 trust" aria-label="How current the numbers are">
          <li>
            <span className={`trust-dot ${priceStatus.kind}`} aria-hidden="true" />
            {priceStatus.kind === "loading" && "Checking prices…"}
            {priceStatus.kind === "live" &&
              (priceStatus.fetchedAt === TODAY ? "Prices checked today" : `Prices checked ${priceStatus.fetchedAt}`)}
            {(priceStatus.kind === "snapshot" || priceStatus.kind === "error") && "Using providers' published prices"}
          </li>
          <li>{capitalize(modelCountWord())} current models</li>
          <li>Claude token counts tested against Anthropic's own counter</li>
          <li>
            <a href="#how-we-check">How we check</a>
          </li>
        </ul>

        <section className="c5 card" aria-labelledby="h-prompt">
          <div className="hd">
            <span className="ti">
              <Icon name="file-text" />
            </span>
            <h2 className="lb" id="h-prompt">
              Prompt
            </h2>
            <span className="end">
              <span
                className="chip static num"
                title="Counted in your browser with the o200k tokenizer. Other providers are estimated with calibration bands, which is why costs are ranges."
              >
                {baseTokens.toLocaleString("en-US")} tokens
              </span>
            </span>
          </div>
          {hasPrompt && examples}
          <label className="prompt-field">
            <span className="sr-only">The prompt as it will ship</span>
            <textarea
              ref={promptRef}
              className="prompt-box"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              spellCheck={false}
              placeholder="Paste the system prompt, instructions and any examples you plan to ship…"
            />
          </label>
          <div className="foot-line">
            <Icon name="lock-simple" />
            <span>
              About {wordsFromTokens(baseTokens).toLocaleString("en-US")} words. Counted on this device, never
              uploaded.
            </span>
          </div>
        </section>

        <section className="c7 card" aria-labelledby="h-usage">
          <UsageCard
            key={`usage-${formSeq}`}
            a={assumptions}
            set={set}
            advancedOpen={advancedOpen}
            setAdvancedOpen={setAdvancedOpen}
            notes={recommendation?.estimate.assumptionNotes ?? []}
          />
        </section>

        {hasPrompt && shown && recommendation && (
          <>
            <section className="c4 card" aria-labelledby="h-split">
              <div className="hd">
                <span className="ti">
                  <Icon name="sparkle" />
                </span>
                <h2 className="lb" id="h-split">
                  Where it goes
                </h2>
                <span className="end">
                  <span className="chip static">{shown.model.displayName}</span>
                </span>
              </div>
              <MoneyBoxes breakdown={shown.breakdown} monthly={shown.costPerMonth.point} dir={dir} />
            </section>

            <section className="c8 card" aria-labelledby="h-models">
              <ModelsCard
                estimates={estimates}
                recommendation={recommendation}
                shownId={shown.model.id}
                onShow={pick}
                requestsPerMonth={assumptions.requestsPerMonth}
                priceNote={priceNote}
              />
            </section>

            <section className="c12 card" aria-labelledby="h-fix">
              <FixesCard findings={findings} onApply={applyFix} onAction={applyAction} />
            </section>

            <section className="c12 card" id="quality" aria-labelledby="quality-title" tabIndex={-1}>
              <QualityCard
                name={shown.model.displayName}
                evidence={evidence!}
                stepUp={recommendation.stepUp?.model.displayName ?? null}
                estimates={estimates}
                runs={runs}
                fingerprint={fingerprint}
                shownId={shown.model.id}
                lab={
                  <QualityLab
                    key={`lab-${formSeq}`}
                    seed={labSeed}
                    featureName={featureName}
                    prompt={deferredPrompt}
                    runs={runs}
                    setRuns={setRuns}
                    maxTokens={labMaxTokens}
                    setMaxTokens={setLabMaxTokens}
                    recommendedModelId={shown.model.id}
                  />
                }
              />
            </section>

            <section className="c12 card" aria-labelledby="h-share">
              <div className="hd">
                <span className="ti">
                  <Icon name="share-network" />
                </span>
                <h2 className="lb" id="h-share">
                  Share
                </h2>
              </div>
              <p className="sum">
                The card shows <b>{shown.model.displayName}</b> at {fmtUSD(shown.costPerMonth.point)} a month.
              </p>
              <p className="sup">
                {pickedEstimate
                  ? `${recommendation.estimate.model.displayName}, the recommendation at ${fmtUSD(recommendation.estimate.costPerMonth.point)}, is listed beside it.`
                  : "Paste it into the PRD or ticket. It carries the assumptions and the quality status."}
              </p>
              <div className="share body">
                <pre className="cardpre" tabIndex={0} aria-label="The cost card, as Markdown">
                  {card}
                </pre>
                <div className="share-act">
                  <button type="button" className={copied ? "btn primary done" : "btn primary"} onClick={copyCard}>
                    <Icon name={copied ? "check" : "copy"} />
                    {copied ? "Copied" : "Copy cost card"}
                  </button>
                  <button type="button" className="btn" onClick={copyShareLink}>
                    <Icon name={linkCopied ? "check" : "link"} />
                    {linkCopied ? "Link copied" : "Copy share link"}
                  </button>
                  <p className="share-note">
                    <Icon name="warning-circle" />
                    The link includes your prompt. It's built only when you click, and no server sees it.
                  </p>
                </div>
              </div>
              {copyError && (
                <p className="notice bad" role="alert">
                  {copyError}
                </p>
              )}
            </section>
          </>
        )}

        <section className="c12 card how" id="how" aria-labelledby="how-title" tabIndex={-1}>
          <div className="how-side">
            <h2 id="how-title">How it works</h2>
            <p>
              A portfolio project by{" "}
              <a href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer">
                Nethren
              </a>
              . Open source under MIT.
            </p>
            <p className="how-links">
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
                View the code on GitHub <ExternalIcon />
              </a>
              <a href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer">
                Back to my portfolio <ExternalIcon />
              </a>
            </p>
          </div>
          <div className="how-body">
            <div>
              <h3>Why I built it</h3>
              <p>
                A price per million tokens doesn’t tell a PM what a feature will cost. I built Token Economist to make
                that decision possible while writing the spec, with the assumptions visible.
              </p>
            </div>
            <div>
              <h3>Try the workflow</h3>
              <p>
                Pick a template, adjust usage and reply length, then compare monthly ranges across {modelCountWord()}{" "}
                models. Review suggested prompt savings and copy the cost card into a PRD or ticket.
              </p>
            </div>
            <div>
              <h3>The product decision</h3>
              <p>
                Cost can be calculated; quality needs evidence. The cheapest option stays unverified until you check it.
                Export up to five samples, run them in your own AI tool and paste the replies back for local scoring.
                Editing the prompt makes earlier evidence stale.
              </p>
            </div>
            <div>
              <h3>Under the hood</h3>
              <p>
                Built with React, TypeScript and Vite. An offline tokenizer and deterministic cost model account for
                conversation history, retries, caching and tools. Vitest checks the calculations and evidence rules.
                Provider differences and unknown reply lengths appear as ranges.
              </p>
              <p>
                Prompts stay in your browser. The app downloads a public price list to check prices, and works offline
                with the prices it ships with. The hosted site uses Cloudflare for traffic and performance analytics.
                Quality results are self-reported, and share links contain the prompt only when you choose to create
                one.
              </p>
            </div>
            <div className="how-check" id="how-we-check">
              <h3>How we check</h3>
              <p>
                <strong>Prices.</strong> Each price comes from the provider's own pricing page, dated. On every visit (at
                most every six hours) the site checks them against OpenRouter's public price list. Where they differ,
                the provider's price is used and the list's is shown beside it, unless ours is more than 90 days old.
                Price changes a provider has announced apply on their date, and long prompts are billed at the higher
                rate some models charge for them.
              </p>
              <p>
                <strong>Models.</strong> A person chooses the lineup. A job compares it with the public model list and
                proposes new, changed and retiring models as a pull request. Nothing changes until someone reviews and
                merges it.
              </p>
              <p>
                <strong>Token counts.</strong> Your prompt is counted in your browser. Other providers split text
                differently, so their costs are ranges. The Claude range was measured against Anthropic's own counter
                on 30 texts, then re-tested on all three Claude models here: every count fell inside it. Google's range
                has not been measured yet.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <span>Token Economist. Ranges, not quotes: the same inputs always give the same numbers.</span>
        <span>
          Built by{" "}
          <a href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer">
            Nethren
          </a>
        </span>
      </footer>

      {toast && (
        <div className="toast" role="status" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" className="toast-action" onClick={() => restore(toast.undo!)}>
              Undo
            </button>
          )}
          <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => setToast(null)}>
            <Icon name="x" />
          </button>
        </div>
      )}
    </div>
  );
}
