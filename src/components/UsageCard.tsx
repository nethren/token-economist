import { useDeferredValue, useMemo, useState } from "react";
import type { ScaleAssumptions } from "../core/types";
import { INPUT_SIZES, OUTPUT_SIZES, matchSize, type SizeOption } from "../core/sizes";
import { countBaseTokens, wordsFromTokens } from "../core/tokenizer";
import { Expand, Icon, Tip } from "./ui";

/** A monthly volume is hard to picture; the daily rate it implies is not,
 *  and the mismatch is where an order-of-magnitude slip shows up. */
function perDay(perMonth: number): string {
  if (perMonth <= 0) return "none yet";
  const d = perMonth / 30;
  if (d < 1) return `about ${Math.round(perMonth / 4.3)} a week`;
  return `about ${Math.round(d).toLocaleString("en-US")} a day`;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Length as a picture: more and longer lines for a bigger size. */
function Lines({ i, n }: { i: number; n: number }) {
  const count = Math.max(1, Math.min(4, Math.round(((i + 1) / n) * 4)));
  return (
    <span className="lines" aria-hidden="true">
      {[...Array(count)].map((_, k) => (
        <span key={k} style={{ width: k === count - 1 && count > 1 ? "60%" : i === 0 ? "35%" : "100%" }} />
      ))}
    </span>
  );
}

/**
 * Length in words a person can picture, answered in tokens. Three ways in:
 * pick a size, measure a real example (the tokenizer is already on the page,
 * so a pasted example is counted exactly), or type the number.
 */
function SizeDial({
  label,
  value,
  onChange,
  options,
  unknownLabel,
  sampleLabel,
  why,
}: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
  options: SizeOption[];
  unknownLabel?: string;
  sampleLabel: string;
  why: string;
}) {
  const [mode, setMode] = useState<null | "measure" | "custom">(null);
  const [sample, setSample] = useState("");
  const deferred = useDeferredValue(sample);
  const measured = useMemo(() => (deferred.trim() ? countBaseTokens(deferred) : null), [deferred]);
  const matched = matchSize(value, options);
  const name =
    value == null ? (unknownLabel ?? "Unknown") : matched ? capitalize(matched.label.replace(/^an? /, "")) : `${value.toLocaleString("en-US")} tokens`;

  return (
    <div className="dial">
      <span className="dial-k">
        {label}
        <Tip className="info sm" title={label} label={<Icon name="info" label={`About ${label}`} />}>
          {why}
        </Tip>
      </span>
      <span className="dial-v">{name}</span>
      <div className="lens" role="group" aria-label={label}>
        {options.map((o, i) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.tokens}
            aria-label={o.label}
            title={o.label}
            onClick={() => {
              setMode(null);
              onChange(o.tokens);
            }}
          >
            <Lines i={i} n={options.length} />
          </button>
        ))}
        {unknownLabel && (
          <button
            type="button"
            className="lens-q"
            aria-pressed={value == null}
            aria-label={unknownLabel}
            title={unknownLabel}
            onClick={() => {
              setMode(null);
              onChange(null);
            }}
          >
            ?
          </button>
        )}
      </div>
      <span className="dial-e num">
        {value == null
          ? "Left unknown, so the estimate flags it"
          : `about ${wordsFromTokens(value).toLocaleString("en-US")} words, ${value.toLocaleString("en-US")} tokens`}
        {mode === "measure" && measured != null ? ", counted from your example" : ""}
      </span>
      <div className="dial-more">
        <button
          type="button"
          className="link-btn"
          aria-expanded={mode === "measure"}
          onClick={() => setMode(mode === "measure" ? null : "measure")}
        >
          Measure an example
        </button>
        <button
          type="button"
          className="link-btn"
          aria-expanded={mode === "custom"}
          onClick={() => {
            setMode(mode === "custom" ? null : "custom");
            if (value == null) onChange(options[Math.floor(options.length / 2)].tokens);
          }}
        >
          Type a number
        </button>
      </div>
      <Expand open={mode === "measure"}>
        <textarea
          className="dial-sample"
          aria-label={`${label}: example text`}
          value={sample}
          placeholder={sampleLabel}
          spellCheck={false}
          onChange={(e) => {
            setSample(e.target.value);
            const n = e.target.value.trim() ? countBaseTokens(e.target.value) : null;
            if (n != null) onChange(n);
          }}
        />
      </Expand>
      <Expand open={mode === "custom"}>
        <label className="dial-input">
          <span className="sr-only">{label}: token count</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            step={10}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          />
          <span>tokens</span>
        </label>
      </Expand>
    </div>
  );
}

/** A labelled number for the less common assumptions. */
function NumField({
  label,
  value,
  onChange,
  hint,
  min = 0,
  step = 1,
  suffix,
}: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
  hint?: string;
  min?: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-num">
        <input
          type="number"
          inputMode="numeric"
          min={min}
          step={step}
          value={value ?? ""}
          placeholder="none"
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
        {suffix && <span>{suffix}</span>}
      </span>
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <label className="switchrow">
      <span>
        <span className="switchrow-t">{label}</span>
        <span className="hint">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

export function UsageCard({
  a,
  set,
  advancedOpen,
  setAdvancedOpen,
  notes,
}: {
  a: ScaleAssumptions;
  set: <K extends keyof ScaleAssumptions>(k: K, v: ScaleAssumptions[K]) => void;
  advancedOpen: boolean;
  setAdvancedOpen: (v: boolean) => void;
  notes: string[];
}) {
  const vol = Math.max(1, a.requestsPerMonth);
  const turns = a.turnsPerConversation;
  const changeTurns = (n: number) => set("turnsPerConversation", Math.max(1, Math.min(50, n)));
  const advancedCount =
    (a.maxOutputTokens != null ? 1 : 0) +
    (a.toolCallsPerTurn > 0 ? 1 : 0) +
    (a.useCaching ? 1 : 0) +
    (a.useBatch ? 1 : 0) +
    (Math.round(a.retryRate * 100) !== 3 ? 1 : 0);

  return (
    <>
      <div className="hd">
        <span className="ti">
          <Icon name="users" />
        </span>
        <h2 className="lb" id="h-usage">
          Usage
        </h2>
        <span className="end">
          <button
            type="button"
            className="chip"
            aria-expanded={advancedOpen}
            aria-controls="advanced"
            onClick={() => setAdvancedOpen(!advancedOpen)}
          >
            <span className="car">
              <Icon name="caret-down" />
            </span>
            More{advancedCount > 0 ? ` (${advancedCount} set)` : ""}
          </button>
        </span>
      </div>
      <div className="dials">
        <div className="dial">
          <span className="dial-k">
            Conversations a month
            <Tip className="info sm" title="Conversations a month" label={<Icon name="info" label="About conversations a month" />}>
              Separate conversations or requests your feature handles each month: people who'll use it, times how
              often each. A rough order of magnitude is enough.
            </Tip>
          </span>
          <label className="dial-big">
            <span className="sr-only">Conversations a month</span>
            <input
              type="text"
              inputMode="numeric"
              value={a.requestsPerMonth.toLocaleString("en-US")}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, "");
                set("requestsPerMonth", digits === "" ? 0 : Math.min(1e9, Number(digits)));
              }}
            />
          </label>
          <input
            type="range"
            className="slider"
            min={2}
            max={7}
            step={0.01}
            value={Math.log10(vol)}
            aria-label="Conversations a month, on a log scale"
            aria-valuetext={`${a.requestsPerMonth.toLocaleString("en-US")} a month`}
            onChange={(e) => {
              const raw = 10 ** Number(e.target.value);
              const mag = 10 ** Math.max(0, Math.floor(Math.log10(raw)) - 1);
              set("requestsPerMonth", Math.round(raw / mag) * mag);
            }}
          />
          <span className="dial-e num">{perDay(a.requestsPerMonth)}</span>
        </div>

        <div className="dial">
          <span className="dial-k">
            Turns per conversation
            <Tip className="info sm" title="Turns per conversation" label={<Icon name="info" label="About turns" />}>
              Back-and-forth exchanges in one conversation. A one-shot task is 1; a short chat, 3 to 5. Each turn
              re-sends the earlier ones, so history grows with every turn.
            </Tip>
          </span>
          <div className="stepper">
            <button type="button" aria-label="Fewer turns" disabled={turns <= 1} onClick={() => changeTurns(turns - 1)}>
              −
            </button>
            <span className="dial-v num" aria-live="polite">
              {turns}
            </span>
            <button type="button" aria-label="More turns" onClick={() => changeTurns(turns + 1)}>
              +
            </button>
          </div>
          <span className="bubbles" aria-hidden="true">
            {[...Array(Math.min(turns, 8))].map((_, i) => (
              <Icon key={i} name="chat-circle-text" />
            ))}
            {turns > 8 && <span className="num">+{turns - 8}</span>}
          </span>
          <span className="dial-e">{turns === 1 ? "one question, one answer" : "each turn re-sends the earlier ones"}</span>
        </div>

        <SizeDial
          label="People send"
          value={a.avgUserInputTokens}
          onChange={(n) => set("avgUserInputTokens", n ?? 0)}
          options={INPUT_SIZES}
          sampleLabel="Paste a typical user message and it's counted exactly…"
          why="The text going in each turn: the user's message, plus anything you attach."
        />
        <SizeDial
          label="Model replies"
          value={a.expectedOutputTokens}
          onChange={(n) => set("expectedOutputTokens", n)}
          options={OUTPUT_SIZES}
          unknownLabel="Not sure yet"
          sampleLabel="Paste a reply you'd be happy with and it's counted exactly…"
          why="How much the model writes back each turn. This drives cost more than anything else, so measure one if you can."
        />

        <div className="dial wide" id="thinking">
          <span className="dial-k">
            Hidden thinking per turn
            <Tip className="info sm" title="Hidden thinking" label={<Icon name="info" label="About hidden thinking" />}>
              Tokens a model spends reasoning before it answers. Billed as output, never shown. Every Claude model
              listed thinks by default. A few hundred for simple replies; agents often use 1,000 to 5,000 per turn.
            </Tip>
          </span>
          <div className="wide-row">
            <label className="dial-input">
              <span className="sr-only">Hidden thinking tokens per turn</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                value={a.reasoningTokensPerTurn}
                onChange={(e) => set("reasoningTokensPerTurn", Math.max(0, Number(e.target.value) || 0))}
              />
              <span>tokens</span>
            </label>
            <span className="dial-e">
              {a.reasoningTokensPerTurn === 0
                ? "0 leaves thinking out of the estimate"
                : "billed as output, never shown to users"}
            </span>
          </div>
        </div>
      </div>

      <Expand open={advancedOpen} id="advanced">
        <div className="advanced">
          <NumField
            label="Reply limit (max_tokens)"
            value={a.maxOutputTokens}
            onChange={(n) => set("maxOutputTokens", n)}
            suffix="tokens"
            hint="Blank means no limit, which is flagged."
          />
          <NumField
            label="Retry rate"
            value={Math.round(a.retryRate * 100)}
            onChange={(n) => set("retryRate", (n ?? 0) / 100)}
            suffix="%"
            hint="Each retry bills again. 3% is a safe default."
          />
          <NumField
            label="Tool calls per turn"
            value={a.toolCallsPerTurn}
            onChange={(n) => set("toolCallsPerTurn", n ?? 0)}
            hint="Search, lookups, functions. 0 for none."
          />
          <NumField
            label="Tokens per tool call"
            value={a.tokensPerToolCall}
            onChange={(n) => set("tokensPerToolCall", n ?? 0)}
            step={100}
            suffix="tokens"
            hint="For RAG, the retrieved passages go here."
          />
          <Switch
            label="Prompt caching"
            hint="Reuse the fixed part of the prompt at a discount."
            checked={a.useCaching}
            onChange={(v) => set("useCaching", v)}
          />
          {a.useCaching && (
            <NumField
              label="Cache hit rate"
              value={Math.round(a.cacheHitRate * 100)}
              onChange={(n) => set("cacheHitRate", Math.min(100, Math.max(0, n ?? 0)) / 100)}
              suffix="%"
              hint="Steady traffic keeps it warm."
            />
          )}
          <Switch
            label="Batch API"
            hint="Results within hours, half price. Not for live chat."
            checked={a.useBatch}
            onChange={(v) => set("useBatch", v)}
          />
        </div>
      </Expand>

      {notes.length > 0 && (
        <ul className="notes">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </>
  );
}
