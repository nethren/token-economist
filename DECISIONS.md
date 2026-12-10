# Token Economist — Decisions Log (append-only)

Format: one dated entry per decision. Never edit past entries; append corrections.

---

## 2026-07-12 — D1: Stack

Vite + React 19 + TypeScript SPA, zero backend. Rationale: the privacy guardrail
(§8) says pasted prompts must never leave the user's machine except on an
explicit Tier-2 run. A pure client-side app makes that true *by construction* —
there is no server to leak to. Cost + lint run entirely in the browser.
Core logic lives in `src/core/` as a plain TS library with no React imports,
so the same code is exercised by the vitest eval suite in Node.

## 2026-07-12 — D2: Tokenizer & calibration (the honesty core)

No public offline tokenizer reproduces Anthropic's or Google's tokenization.
Using OpenAI's o200k BPE for everything and calling it exact would be false
precision (§8). Design:

- Base count: `gpt-tokenizer` (o200k_base), pure JS, deterministic, offline.
- Each model in the registry carries a **calibration band** `{point, low, high}`
  applied to the base count:
  - OpenAI o200k models: 1.00 [0.98, 1.02] — same BPE, essentially exact.
  - Anthropic: 1.15 [1.05, 1.30] — Anthropic's own guidance is that
    tiktoken-style counts undercount Claude tokens by ~15–20% on prose, more
    on code/non-English. (Source: Anthropic API docs / claude-api skill,
    2026-06 snapshot.)
  - Google: 1.05 [0.95, 1.20].
- Cost is therefore always a **range**; the point estimate is labeled with the
  calibration source. This satisfies §4 (deterministic + free) while staying
  honest about tokenizer mismatch.
- Anthropic's free `POST /v1/messages/count_tokens` exists and the spec permits
  it, but it transmits the prompt — so it is **opt-in only** (used in the live
  eval and offered as an explicit "refine with provider count" action, never
  the default path).

## 2026-07-12 — D3: Pricing table

`src/core/models.json`-style registry in `src/core/models.ts` with per-model:
input/output $/MTok, cache-read multiplier, cache-write multiplier, batch
discount, context window, max output, calibration band, `pricesAsOf` date.
Anthropic prices from the 2026-06-24 official table (Fable 5 $10/$50,
Opus 4.8 $5/$25, Sonnet 5 $3/$15 — intro $2/$10 to 2026-08-31 noted but the
standard price is used to avoid a cliff surprise — Haiku 4.5 $1/$5). OpenAI
and Google prices from Jan-2026 public price lists, flagged `verify: true` so
the UI shows a "confirm current pricing" hint. Adding a model = adding one
object literal; no code changes (§5.5).

## 2026-07-12 — D4: Output-token estimate

The output side cannot be tokenized in advance. The user states either an
expected output length (words or tokens) or a max-tokens cap. The estimator
uses a triangular band: low = 0.5×expected, high = min(1.5×expected, cap).
If only a cap is given, expected = 0.6×cap. If neither, we default to
250 tokens and the linter flags "missing output cap" as a finding.

## 2026-07-12 — D5: Request model (what "per-request" means)

Full production request per §5.1, averaged over a conversation of N turns:
turn t input = staticPrefix + Σ_{i<t}(userIn+output) + userIn + toolOverhead.
Averaged closed-form: perTurnInput = P + U + (N−1)/2·(U+O) + tools.
Caching: hitRate fraction of P billed at cache-read rate; misses pay the
write premium. Retries multiply the whole thing by (1+retryRate).
All assumptions are explicit, editable, and printed on the cost card.

## 2026-07-12 — D6: Eval design (offline vs live)

Offline (always runs, zero network — vitest stubs `fetch` to throw):
determinism (same input ⇒ byte-identical estimate), zero-network proof,
token-count regression fixtures, linter usefulness (top suggestion on a
deliberately bloated prompt must yield a real, re-tokenized reduction ≥15%).
Live (opt-in, needs ANTHROPIC_API_KEY): compares calibrated counts against
the provider's free count_tokens endpoint; asserts the range contains the
true count and the point is within ±12%. Headline metric comes from this.

## 2026-07-12 — D7: Tier-2 quality measurement

Provider adapters behind one interface (`ProviderAdapter`), called directly
from the browser with a user-pasted API key (Anthropic supports direct
browser access via the `anthropic-dangerous-direct-browser-access` header;
OpenAI-compatible adapters likewise). Bounded: ≤5 samples × ≤2 models per
run, hard max_tokens, cost previewed from the estimator before the Run
button activates. Results cached in localStorage keyed by
hash(model+prompt+input+params). "Good enough" = user-defined checks:
contains / regex / valid-JSON / manual pass-fail. Per-example outcomes shown,
not just averages.

## 2026-07-12 — D8: Linter fixes must be applicable to be evaluable

First eval run failed the ≥15% reduction bar: only the text-cleanup rules
(dedupe, filler, whitespace) had machine-applicable fixes, worth 3.65% on the
fixture. Rather than lowering the bar, the two structural findings gained
faithful `apply` transforms: few-shot trim keeps the 2 largest example
blocks; stuffed-context swaps the detected blob for a retrieval placeholder
(the static-prefix half of what "use retrieval" means). Measured result:
87.6% reduction (2,299 → 284 tokens) with claimed savings verified within
±25% of re-tokenized reality.

## 2026-07-12 — D9: UI

Ledger visual system (IBM Plex Serif/Sans/Mono, pale ledger paper, accounting
red for spend, green for verified). Signature element: every cost drawn as a
low—point—high band bar on a shared scale — the honesty constraint made
visible. Recommendations carry an UNVERIFIED/QUALITY-CHECKED stamp that flips
only when the user's own check passes. Verified responsive to 390px, reduced
motion respected, visible focus states. Bundle is ~2.2MB minified because the
o200k BPE ranks ship to the browser — accepted as the price of fully-offline
tokenization (privacy by construction beats bundle size for this tool).

## 2026-07-12 — D10: Final self-score against §7

- Cost accuracy: pinned-vector + repeatability tests pass; provider-truth
  check is opt-in (±12% point / band-contains-truth) since it must transmit
  fixture text. OpenAI counts exact by construction.
- Determinism: enforced with fetch/XHR landmines in the suite. PASS.
- Suggestion usefulness: 87.6% measured on the bloated fixture. PASS.
- Decision usefulness: paste → stamped recommendation + range + card, no code.
- Headline metric: "honest range contains the provider's true count, point
  within ±12%, at zero estimation cost."
Open items honestly noted: Google has no Tier-2 adapter yet (config-only
addition); intro pricing for Sonnet 5 shown as standard price; OpenAI/Google
prices flagged verify-before-commit.

## 2026-07-12 — D11: PM-persona test drove a P0 correctness fix in the advice

Ran two realistic scenarios as a non-technical PM (ticket classifier; RAG
docs chatbot at 200k conv/mo). Four defects found and fixed, with eval
coverage so they stay fixed:

1. **Recommendation contradicted the north star.** With no quality data,
   `recommend()` defaulted to the cheapest *workhorse* tier — steering the
   docs-chatbot user to a $7,939/mo model while $1,339 and $1,936 options sat
   above it in the same table. New contract: unverified recommendation is
   always the CHEAPEST usable model, framed as a verify-first hypothesis,
   with a named step-up ("if it falls short, next is X at $Y/mo") and a
   cost-and-tier-monotonic shortlist (start here / balanced / safest step
   up). Tier labels alone proved non-monotonic in cost (GPT-5 frontier <
   Gemini Pro workhorse), so the shortlist walks the cost-sorted list and
   only adds entries that raise both tier and cost.
2. **Two different "cheap model" answers.** Headline said GPT-5 mini; the
   cheaper-tier lint finding said Haiku (it was scoped to the reference
   provider). Both now derive from one function, `cheapestUsable()`, and an
   eval test asserts they agree.
3. **The linter missed prose doc dumps** — the #1 fix for a RAG feature.
   `findDataDump` only matched bullet/JSON/CSV lines; realistic FAQ/API docs
   are Q&A paragraphs. Detector now also matches Q:/A: and key-value shapes
   and treats blank lines as run-neutral. New fixture test locks it in
   (fires on an 80-entry FAQ dump, saving ~$19–24k/mo in the scenario).
4. **Biggest savings weren't actionable.** Findings can now carry a
   serializable `action` (enable-caching, set-output-cap) rendered as a
   one-click button; verified in-browser that clicking resolves the finding
   and re-prices everything.

Also: tokens translated for PMs everywhere (≈ words / pages next to every
token figure, "Response length limit (max_tokens)" relabel, o200k jargon
moved to a tooltip), and a 3-step how-to strip. Suite grew 29 → 34 tests.

## 2026-07-17 — D12: Evaluation-driven improvements (permalink, presets, breakdown, staleness, reasoning tokens)

An external product evaluation (TokenEconomist_Evaluation.md) prioritized a
roadmap; the "quick wins" plus one high-impact bet were implemented, all
within the locked constraints (deterministic free path, ranges, no eval
loosening). Notably, the evaluation's flagship "close the cost-quality loop"
was already built (D11's `recommend()` policy), and "exact per-provider
token counting" was rejected for the default path — it requires network
calls, which the determinism landmines forbid by design (it remains the
documented opt-in from D2).

1. **Shareable permalink** (`src/core/share.ts`): feature name + prompt +
   assumptions + reference model round-trip through the URL *fragment* as
   URL-safe base64 JSON (versioned, garbage-tolerant, ill-typed fields fall
   back to defaults). Fragments never reach a server, so the privacy
   guarantee holds by construction. "Copy share link" sits next to "Copy as
   Markdown" — the cost card becomes a link someone can open, not just read.
2. **Feature templates** (`src/core/presets.ts`): classifier / support bot /
   RAG / agent / summarizer starters that prefill both prompt and the
   assumption *shape* of that workflow (RAG = retrieved context as tool
   tokens, agent = tool loops + reasoning, summarizer = batch). Answers "my
   feature isn't one prompt" without new engine machinery.
3. **Where the money goes** (`CostBreakdown` on every estimate): the point
   scenario split into prefix / user+history / tools / output / reasoning,
   with retry+batch folded into each component so they sum exactly to the
   total (eval-tested). Rendered as a stacked bar under the recommendation
   (reasoning is striped — hidden spend shouldn't look like visible output)
   and as a percentage line on the card. `prefixShareOfCost` now derives
   from the same breakdown.
4. **Stale-price flag**: `priceAgeDays(pricesAsOf, onDate)` is pure; the UI
   passes today, the card passes its injectable `generatedAt`, so cards stay
   byte-deterministic. Prices >90 days old show "prices N mo old — verify"
   instead of the softer "verify pricing".
5. **Reasoning-token accounting**: `reasoningTokensPerTurn` (default 0 —
   all prior numbers unchanged, verified by an equality test). Billed at
   output price per turn, counted against the context window, but NOT
   compounded into history — providers strip thinking blocks from
   subsequent-turn context. Flagged in assumption notes and on the card.

Suite grew 34 → 48 tests; thresholds untouched. Verified end-to-end in the
browser (presets, permalink reload restore, garbage-hash fallback, breakdown
reactivity, stale flags).

## 2026-07-17 — D13: PM-language cost split + opt-in live prices

1. **"Where the money goes" redesign.** The first version's inline legend was
   cramped and used engineer vocabulary. Now: a sunken card with the split as
   sorted rows (biggest driver first) and aligned %/$ columns, and one shared
   vocabulary exported from card.ts (`BREAKDOWN_LABELS`) so the UI and the
   Markdown card always say the same words: "fixed instructions",
   "messages + chat history", "tools & retrieved data", "hidden thinking",
   "the model's replies". Each row carries a one-line plain-English tooltip.

2. **Opt-in live price refresh** (`src/core/livePrices.ts`). The determinism
   guarantee protects the *estimate function*, not the price table — prices
   were always config input (D3). So live prices don't touch the free path:
   an explicit "Update prices" button fetches OpenRouter's public model list
   (no key, CORS-open, prices per token) and maps it onto the registry.
   - `applyLivePrices(models, payload, date)` is pure and offline-tested
     (garbage payloads, malformed prices, uncovered models → snapshot kept).
   - Only `fetchLivePrices` touches the network, only on click. The prompt is
     never transmitted; the button's tooltip says exactly that. The eval
     landmines still pass — estimate/lint/card never call it.
   - Honesty: refreshed models get `priceSource: "live"`, pricesAsOf = fetch
     date, a green "live price <date>" badge, and the card discloses
     "refreshed from a public price list (openrouter.ai) on <date> at the
     user's request". Failures keep previous prices and say so in red.
   - Observed live: Sonnet 5 returns $2/$10 (the intro price actually billed
     today) vs the $3/$15 standard snapshot — exactly the drift this feature
     exists to surface. registry-id → OpenRouter-slug map is one line per
     model.

Suite 48 → 52 tests; thresholds untouched. Verified in-browser: refresh
updates all 7 models and re-sorts the table; sabotaged fetch shows the error
note and keeps prices.

## 2026-07-17 — D14: Automatic price refresh (no button required)

Request: keep prices current without user action ("trigger on every prompt
input"). Rejected the literal mechanism — a fetch per keystroke would hammer
a price list that changes on a scale of days and return identical data —
and implemented the goal instead:

- `autoLoadPrices(models, storage, now)` runs once on app load: serve from a
  localStorage cache when it is <6h old (`PRICE_CACHE_TTL_MS`), otherwise
  fetch and remember. A failed fetch falls back to the last known prices;
  a first run offline keeps the bundled snapshot with an honest note.
  Storage and clock are injected, so every branch is offline-tested.
- The "Update prices" button became a small "refresh now" (manual retry /
  force-skip-cache); it is no longer required.
- Honesty copy updated because the app is no longer zero-network by default:
  masthead badge now reads "deterministic · free · prompt never leaves the
  tab", and the footer states that the only automatic network call downloads
  a public price table. The determinism landmines still pass — core
  estimate/lint/card never fetch; the auto-refresh lives in the React layer
  and only swaps the registry input.
- Status line distinguishes "auto-updated · <date>", "(cached)", "couldn't
  reach the live price list — using bundled snapshot", and "refresh failed —
  keeping the previous prices".

Suite 52 → 57 tests. Verified in-browser: fresh load auto-updates all 7
models with no interaction; reload serves "(cached)" with zero requests to
the price source; cleared-storage + blocked network degrades to the snapshot
with the honest note and no fake "live" badges.

## 2026-07-17 — D15: The journey is the layout (UX restructure)

User feedback: the two-column layout didn't read as a flow, the Quality Lab
was buried, the UNVERIFIED stamp had no visible connection to the thing that
flips it, and the "Savings priced against" model selector felt redundant.
Restructured (with PRODUCT.md written first — register: product):

1. **Single-column 4-step journey** replacing the two-column grid, in the
   order the decision is actually made: ① Paste the prompt (templates) →
   ② Say how it runs at scale → ③ Check quality (optional, a few cents) →
   ④ Read the decision (recommendation, money split, model table, savings
   actions, cost card). The numbered how-to strip is gone; the steps ARE the
   numbers. A real sequence, so numbered headers are earned, not scaffold.
2. **Sticky verdict bar** under the masthead — current pick, $/mo, stamp —
   keeps the live result in view while steps 1–2 are edited (the feedback
   loop the two-column layout used to provide).
3. **Stamp ↔ Quality Lab linkage, both directions.** The stamp (verdict bar
   and recommendation box) is now an anchor to step 3 with an explanatory
   tooltip; step 3 opens with a status strip that states the contract in
   plain language: amber "nothing measured yet — the recommendation stays
   UNVERIFIED until a check passes" / amber "ran but nothing passed yet" /
   green "quality-checked". `scroll-margin-top` keeps anchored steps clear
   of the sticky bar.
4. **Savings selector removed.** Lint savings are now auto-priced against
   the RECOMMENDED model — the price the user will actually pay — instead of
   asking them to pick a reference. Consequence: the "cheaper tier fits"
   finding no longer fires (reference is already cheapest); the headline
   recommendation carries that message. Tradeoff accepted: teams committed
   to a specific pricier model lose "price savings against MY model" — can
   return as an advanced option if asked for.
5. **Fixed a pre-existing 390px overflow** the narrow layout surfaced:
   hidden InfoDot popovers (absolute, centered) widened the page; on ≤700px
   they now hang leftward from the marker.

Suite still 57 tests (UI-only change). Verified in-browser at 1440px and
390px: step order, stamp click scrolls to step 3 under the sticky bar,
zero horizontal overflow, savings note names the recommended model.

## 2026-07-20 — D16: Visual overhaul — "the Instrument" (DESIGN.md v2)

Two-stage redesign at the user's request, with PRODUCT.md/DESIGN.md written
first (impeccable init; register: product).

Stage 1 (preserve): motion system + hero moment on the paper ledger — press
physics on every button (scale 0.97, custom ease-out), re-price transitions
on band bars/cost-split segments (state-change feedback, deliberately
transitioning width on micro-elements), rubber-stamp press animation when
the verdict flips, one-time step-arrival stagger, Quality Lab open reveal,
sticky verdict bar that lifts only when stuck (IntersectionObserver
sentinel), row hovers gated to (hover:hover), brand mark.

Stage 2 (overhaul): user rejected the paper-ledger look as lifeless.
New system: dark green-black instrument desk (#0f1512 family — evolved from
the brand's own ink hue, not generic hacker-dark); bone text; money in
JetBrains Mono; display/UI in Archivo Variable (wdth axis nameplate);
IBM Plex + Google Fonts links dropped for self-hosted @fontsource variable
fonts. Concept: the machine is dark, its OUTPUTS are printed paper — the
verdict card and cost card render as light ruled receipts (--receipt
tokens), the page's only light surfaces, systematic not accidental.
index.css keeps legacy aliases (--paper→--bg, --ink→--text) so the older
stylesheet vocabulary re-themes wholesale; inverted-semantics spots fixed by
hand (inputs, tooltip, buttons, stamps-on-receipt, favicon, mark).

Verified: 57 tests + build green (UI-only change), WCAG AA spot-checks pass
(5.3–13.7 contrast on key pairs), zero horizontal overflow at 390px, fonts
confirmed rendering in-browser. Known deliberate exception: width/left
transitions on band-bar micro-elements (design hook flags layout-transition;
scaleX would distort the band's edge borders — accepted).

## 2026-07-20 — D17: Machine + Live Receipt (layout rebuild)

User rejected D16 as "just a background change" — correct diagnosis: tokens
changed, hierarchy didn't. Presented four directions (machine+receipt, Swiss
report, cockpit bento, gauge cluster); user chose machine+receipt hybridized
with the most suitable standout element of the others — the gauge cluster's
instrument language (LED readout, switches, lamps) for the machine side,
plus the Swiss giant-figure for the receipt total. Bento rejected as
fighting the split-screen concept.

Build: new Receipt.tsx (printed decision: stamp, ~56px red total,
dot-leader rows, split bar, model bar chart, top-3 savings with one-click
actions, quality line, torn-edge pseudo-elements); App.tsx became a
two-column workbench (machine rail: LED via DSEG7 npm font, numbered
sections, switch-styled toggles, status lamp, price footer); ModelTable
gained tableOnly and, with the raw Markdown card, moved into <details>
below the receipt; verdict bar + sentinel deleted (the receipt is the live
verdict). Findings' full list now lives on the receipt (top 3) + raw card.

Text-density: the decision surface went from four paragraph-heavy panels to
one artifact where every number has a visual (bar, chart, LED) and prose is
limited to the recommendation reason. Verified in-browser: live reprint
(LED 5.74→57 and receipt total on input change), stamp→machine anchor,
switches, zero overflow at 390px and 1440px. 57 tests, lint, build green.

## 2026-07-25 — D18: palette/type correction + LED removal + quality exposed

Feedback on D17: green-tinted dark clashed with the type ("not readable,
ugly"), LED readout "corny", Quality Check missable under a dropdown.

- **Color:** dropped the green cast entirely — desk is now neutral gunmetal
  (#0f1012 family, neutral rules, `--text #ececee`). Locked to ONE accent
  (accounting red `#e05545`/`#b3382c`); green and amber demoted to pure
  semantic state (verified/savings/live vs unverified/stale). WCAG AA
  re-verified in-browser (5.2–14.4 on all key text pairs).
- **Type:** Archivo/JetBrains → Geist + Geist Mono (@fontsource variable,
  self-hosted). Sans+mono from one family = cohesive and readable on dark;
  removed every `font-stretch` (Geist has no width axis, they were no-ops).
  Removed `dseg` dependency.
- **LED readout removed** from the machine head (markup + CSS). The receipt's
  giant red total is the single hero number; the LED was redundant/gimmicky.
- **Quality Lab un-hidden:** was a `<details>` dropdown, now an always-open
  panel in machine section 3 (details→div in QualityLab.tsx). Amber status
  strip + status lamp signal the unstarted state.

UI-only: 57 tests, lint, build green. Verified in-browser at 1440px and
390px (no overflow, LED gone, lab inline, Geist rendering).

## 2026-07-25 — D19: full redesign — editorial, light-first (DESIGN.md v5)

Proper UX audit (ran the live app on a 2560px monitor) confirmed the user's
critique: (1) the app used exactly 50% of a wide monitor — 1280px cap + a
560px centered "receipt" marooned in a void; (2) it read as AI-generated —
mono font on ALL text (cockpit-cosplay), skeuomorphic torn-paper receipt with
a ✂ cut-line and dotted leaders; (3) the entire Quality panel was drenched in
alarm-red for an optional feature; (4) dark-only; (5) real bug — an empty
prompt still printed a full $5.74/mo decision against 0 tokens (no empty
state). No JS crashes; engine robust (0→$0, huge→$27k, no NaN).

Redesign (design-taste-frontend-v1 + emil-design-eng; user picked "warm
editorial + ink red, light-first"):
- **index.css rewritten**: light-first warm-paper token system as `:root`,
  dark under `:root[data-theme="dark"]`. Sans (Geist) is the base for ALL
  text; mono (Geist Mono) only for `.num`/code. One accent = brick-red for
  cost; green/amber demoted to semantic state. Contrast AA both themes.
- **Theme toggle**: App state → `data-theme` on <html> + localStorage, seeded
  from prefers-color-scheme. Header button (sun/moon). Persists across reload.
- **Metaphor deleted**: Receipt.tsx rewritten from skeuomorphic "receipt" to
  a clean `.decision` panel — verdict headline + two analytics grids
  (money-split | model chart; savings | quality) + empty state. No torn
  edges, scissors, dot leaders.
- **Monitor fill**: App.tsx → app bar + two-pane layout, `max-width 1680px`,
  results pane uses internal grids so width is filled by content (50%→66% of
  a 2560px screen, results pane ~1164px).
- **Quality de-red**: calm amber-tinted status + neutral lab panel; red only
  on the cost figure.
- **Empty state**: blank prompt now shows an inviting "Paste a prompt" panel.
- App.css fully rewritten (the old 1700-line file had layered dead concepts:
  masthead/cols/panel/verdict-bar/instrument/workbench/receipt). New file
  covers every class the untouched components still use (mtable, bandbar,
  costsplit, lab, results-table, field, stamp, etc.) so nothing breaks.

UI-only: 57 tests, lint, build all green. Verified in-browser at 2560px
(light+dark), 1440px, 390px (no overflow), empty state, toggle persistence,
WCAG AA (5.2–14.4). Removed dseg dependency earlier (D18); Archivo/JetBrains
already gone. This is the design of record; v2–v4 are dead.

## 2026-07-25 — D20: copy pass (stop-slop) + Quality Lab QA fix

Copy pass across all visible UI strings (stop-slop skill): tightened the
empty state, recommendation reasons (card.ts), decision-panel quality text,
labstatus, tooltips, price status, and the money-split labels
("fixed instructions"→"your instructions", "the model's replies"→
"the replies", etc.). Removed em-dashes from every user-facing string
(kept the "—" placeholder glyph on empty number fields, which is a UI
convention, not prose). Two copy assertions updated in tests (reason now
says "check" not "quality lab"; breakdown labels renamed); 57 tests green.

Text → visual, to cut the density:
- Quality Lab's four-sentence warning paragraph became one short lead line
  plus three fact chips (≤5 samples × 2 models · keys stay in this tab ·
  results cached, re-runs free).
- The footer paragraph became a trust-badge row (Ranges, not quotes · Cost
  path never calls a model · Prompt stays in your tab) plus one caveat line.

QA fix (the formatting bug in the screenshot): the Quality Lab's inner
`.lab-grid` was a 2-column layout gated by a *viewport* media query, but the
lab lives in the ~383px controls rail, so on desktop it forced ~180px
columns that wrapped every model name and clipped the "reply is valid JSON"
select. Rebuilt as a clean single-column flow: full-width model list (one row
per model, provider inline, 0 wrapped), full-width test-inputs, and a
1fr/88px row for the pass-check + reply-cap. Verified in-browser: 0 wrapped
model rows, select not clipped, no overflow at 1440px or 390px, both themes.

## 2026-07-27 — D21: empty-by-default inputs + subtle motion

Two requests. (1) Prompt and feature-name inputs now start empty with
placeholder text instead of pre-filled with the sample prompt, so first load
shows the empty-state decision panel and invites a paste or a template.
Removed the CLASSIFIER_PROMPT default import (presets still use it).

(2) Three subtle animations (user chose these from four; skipped the copy-pop),
all under ~260ms, custom ease-out, and disabled under prefers-reduced-motion:
- **Cost figure count-up**: the hero $/mo rolls to its new value when an
  assumption changes (rAF hook `useCountUp` in Receipt.tsx, no library). First
  mount shows the value directly; only later changes animate, so the panel
  entrance owns the first appearance. Bug found + fixed in QA: seeding `start`
  from performance.now() while comparing against the rAF timestamp made t<0 for
  one frame and flashed a negative dollar value; now `start` is seeded from the
  first rAF timestamp and t is clamped to [0,1].
- **Decision reveal**: `.decision:not(.decision--empty) > *` fade-up staggered
  0/60/120/165ms, and `.dc-model-bar > div` grows from scaleX(0) once. Fires on
  empty→filled mount only (editing re-renders in place, doesn't re-trigger).
- **Theme-toggle polish**: sun/moon svg keyed so it remounts on flip, running
  `icon-in` (rotate -90°+scale 0.5→1, fade). Big surfaces (.decision/.appbar/
  .lab) got a background/border color transition so light↔dark crossfades.

Verified in-browser: count-up interpolates cleanly (no bad frames), reduced
motion jumps instantly, reveal/icon animations fire, no console errors. 57
tests, build, lint green.

## 2026-09-01 — D22: Quality Lab keys move behind a loopback-only boundary

The original Tier-2 adapters accepted keys in React state and called provider
APIs directly from the browser. That was convenient for a one-machine
prototype, but it was the wrong security boundary for a public portfolio
project: browser code should never receive long-lived API credentials.

Quality Lab remains part of the product, with two explicit modes:

- `npm run dev` and production/static builds are estimate-only. The Quality
  Lab remains visible, explains that it is local-only, and cannot make paid
  calls.
- `npm run dev:quality` starts Vite plus a Node service bound to
  `127.0.0.1:8787`. The service reads `ANTHROPIC_API_KEY`,
  `OPENAI_API_KEY`, and `GEMINI_API_KEY` from the process environment or
  ignored `.env.local`; keys never cross the browser boundary.

The service accepts only local origins, JSON under 64 KiB, registered
provider/model pairs, bounded prompt/input sizes, and 16–1024 output tokens.
It exposes no general-purpose URL forwarding and never logs prompts, outputs,
or credentials. Anthropic, OpenAI, and Google are supported so every model in
the estimator can also be measured. Cached-result and cost-preview behavior
is unchanged. The launcher also generates an ephemeral per-run token shared
only by Vite and the service, preventing unrelated localhost pages or
processes from invoking the paid-call route.

## 2026-09-01 — D23: Official pricing and cache-threshold refresh

The pre-publication review rechecked every bundled model against official
provider documentation. Anthropic made Claude Sonnet 5's launch price of
$2/$10 per million input/output tokens permanent and cancelled the planned
September 1 increase to $3/$15, so the registry now uses $2/$10.

The same pass corrected cache thresholds to 1,024 tokens for Claude Opus 4.8
and Sonnet 5, 4,096 for Haiku 4.5, and 2,048 for Gemini 2.5 Pro/Flash. Google
cache-hit multipliers now reflect the documented 10% of standard text-input
price. GPT-5, GPT-5 mini, Gemini 2.5 Pro/Flash, Opus 4.8, and Haiku 4.5 base
prices already matched their official tables. All bundled rows are stamped
2026-09-01.

Sources:
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- https://developers.openai.com/api/docs/models/gpt-5
- https://developers.openai.com/api/docs/models/gpt-5-mini
- https://ai.google.dev/gemini-api/docs/pricing
- https://ai.google.dev/gemini-api/docs/caching

## 2026-09-15 — D24: Quality status is counted, never inferred

`recommend()` computed its pass rate over *reviewed* samples but printed the
*total* sample count, so a single reviewed sample certified a model with
"passed your check on all 5 samples" and set `verified: true`. Reproduced
directly: `[true, null, null, null, null]` produced exactly that string. Its
mirror image was equally wrong — a reviewed but sub-threshold run (one pass,
one failure) fell through to "No quality data yet.", reporting observed
failure as absent evidence.

Runs are now summarised by `summarizeRun()` into an explicit `QualityStatus`
(total, reviewed, passed, failed, unreviewed, rate, complete, checkName) with
five states: `not-run`, `unreviewed`, `incomplete`, `passed`, `failed`. Only a
*complete* run — every sample judged — can verify, and the existing 80%
eligibility threshold is preserved among complete runs as `PASS_THRESHOLD`.
Failures are always stated; nothing is dropped to improve a score. The status
now travels on the `Recommendation`, so the decision panel and the Markdown
card cannot print different counts. Claims name the check that ran ("valid
JSON"), because a format check is not a correctness check.

The recommendation also stopped claiming task complexity. `isSimpleTask` is a
keyword hint whose alternatives lacked a trailing boundary, so `spell` matched
"spelling", `moderat` matched "moderately" and `label` matched "labelled" — an
essay prompt read as bounded classification, and changing one word flipped the
advice without changing the task. The alternatives are now anchored on both
sides, and more importantly `recommend()` no longer takes the flag at all:
before evidence exists the copy is "Lowest estimated cost to test … Quality has
not been tested." The tool states what it priced, not what it believes a model
can do.

Scope: Phase 1 of `documentation/PRD-token-economist-improvements.md` only.
TE-03 (multi-stage workflow), TE-04 and TE-05 are untouched. Deterministic and
offline paths are unchanged, no paid call was made, and no pricing was altered.
Verification and remaining limitations are recorded in `documentation/tests.md`.

## 2026-09-17 — D25: Quality evidence expires with its configuration

A `MeasureRun` recorded the model, the check and the results, but nothing about
the prompt or reply cap it measured, and nothing cleared runs when the prompt
changed. So you could run a check, earn the "quality-checked" stamp, rewrite the
prompt completely, and keep the stamp. The card would still report that a model
passed your check. This is the one row of the TE-01 regression matrix that the
earlier fix left open, and it is the same failure as the partial-review bug:
claiming more than the evidence supports.

Runs now carry `ranAgainst`, a fingerprint of the prompt plus the reply cap,
stamped by `runMeasurement` rather than by callers — a fingerprint you have to
remember to attach is one you will forget. `recommend()` takes the current
fingerprint and treats any mismatch as a fifth state, `stale`: it never
verifies, and it is not reported as a failure or as missing data either,
because evidence from another configuration simply does not apply. The card
marks the run STALE rather than counting it.

`maxTokens` moved from Quality Lab local state up to `App`, because it is part
of the configuration a result is valid for and the fingerprint has to see it.

The Lab also gained a dev-only fixture that seeds the passed, failed, partial
and stale states. Producing real evidence costs money, which meant these states
had never been looked at in a browser. The fixture is gated on
`import.meta.env.DEV`, so production builds drop it, and it makes the feature
demonstrable without provider credentials. All four states were then verified
across the stamp, both panels and the Markdown card.

Verification: lint clean, 83 tests passing (5 new), build clean. No paid call
was made and no pricing changed.

## 2026-09-17 — D26: Quality evidence is brought by the user, not bought by the app

Supersedes the paid path in D13 and the loopback service in D18. The Quality
Lab used to make real provider calls through a loopback-only Node service that
held the keys. It was safe, and almost nobody could use it. Trying the feature
meant cloning the repository, writing an `.env.local`, holding a provider key,
and starting a second process. A hosted build could not run it at all by
design, which is exactly where a portfolio project is seen. The most
interesting half of the product was gated behind a setup ritual.

The app now exports a **check pack**: a Markdown brief carrying the prompt, the
samples, the pass condition, the reply cap and the instructions. The user runs
it in whatever AI tool they already pay for, pastes the replies back, and
`buildPastedRun()` scores them locally with the same `scoreOutput` the paid path
used. The scoring, the status accounting, the staleness rule and the card are
unchanged. Only the transport changed: from our process calling a provider, to
the user's own tool doing it.

What this buys:

- The hosted build is now the complete product. Nothing is disabled in it.
- No key ever exists, so no key can leak. The strongest form of the D18
  boundary is not guarding the key, it is not having one.
- The spend is on the user's account, in their own tool, where they can see it.
  The app previews the cost and charges nothing.

What it costs, stated plainly: token counts for pasted replies are offline
estimates rather than provider-reported usage, and the evidence is
self-reported. The app cannot witness that a reply came from the model it is
attributed to. So every run carries `source`, the panel says "replies you
supplied", and the card says the evidence is self-reported. Demo fixtures are
labelled `demo` and can never render as a measurement. An unverifiable claim
presented as a measurement would be the same dishonesty the whole quality path
was built to avoid.

Removed: `server/quality-proxy.mjs`, `server/dev-quality.mjs`, the
`dev:quality` script, the `/api/quality` Vite proxy, the
`__QUALITY_LAB_LOCAL__` define, `tests/quality-proxy.test.ts`, and the
`runMeasurement` / `ResultCache` / provider-adapter layer. The result cache went
with them: re-scoring pasted text is free, so there is nothing left to cache.

Verification: lint clean, 88 tests passing (5 skipped), build clean. The
production bundle was grepped for `api/quality`, `QUALITY_LAB`, `loopback`,
`apiKey` and the dev fixture — zero hits for each.

## 2026-09-17 — D27: One document out, one document back

D26 moved the model call to the user's own AI tool but left the paste-back as a
form: one textarea per sample, filled in one at a time. For five samples that is
five copy-paste round trips between two windows, and the friction lands exactly
where the user is least invested — after they have already done the work. A
feature nobody finishes is not much better than a feature nobody can start.

The pack now specifies its own return format. It asks for a single document
carrying the configuration id and `## Reply N` sections, and `parseReplyPack()`
reads that back out of one paste. The flow is: prompt → scale → download the
check → run it → paste the reply → score.

`parseReplyPack` is deliberately forgiving about formatting and deliberately
strict about alignment. It accepts `## Reply 1`, `### Reply 1:`, `Output 2`,
`Answer #3`, unwraps a code fence around the whole document or around one
reply, and falls back to horizontal rules or, for a single sample, to the whole
paste. What it will not do is guess: a reply numbered outside the sample range
or repeated is dropped with a warning rather than shifted into a neighbouring
slot, because a reply attributed to the wrong sample is worse evidence than a
missing one, and the user cannot see the mistake.

The declared configuration id is now authoritative for `ranAgainst`. Paste a
document generated before a prompt edit and the run records the configuration
it actually measured, so it reports stale instead of being re-badged as
current. The mismatch is also surfaced at paste time, before scoring.

The scale inputs were cut from nine fields and two toggles to four fields:
conversations per month, turns per conversation, user tokens per turn, and
expected reply tokens. Reply cap, retry rate, tool calls, tokens per tool call,
thinking tokens, caching and batch moved into an advanced panel, which opens
itself when a lint action changes something inside it — a control the user
cannot see changing on its own looks like a bug. Nothing was removed from the
model; the estimate still prices all of it, and the defaults are unchanged.

Verification: lint clean, 100 tests passing (12 new, all on the parser and the
configuration-id stamping), build clean. The whole flow was walked in the
browser: download, paste a realistic reply document with a fenced JSON answer, a
prose answer and a bare JSON answer, read 3 of 3, score 2/3 as failed, then edit
the prompt and confirm the amber mismatch warning and the STALE card line.
Contrast for the new parse banner and advanced summary measured above 6.7:1 in
both themes.

## 2026-09-17 — D28: Ask for lengths in words, not tokens

D27 cut the scale form to four fields but did not ask whether those four were
answerable. Two of them were not. "User tokens / turn" and "Expected reply
tokens" are denominated in a unit nobody can estimate by eye: a PM knows the
reply is a short paragraph, and has no idea whether that is 60 tokens or 600.
The fields carried a words hint, but backwards — you had to supply the token
number to be told the word count. So the honest answer for most people was a
guess, on the input the tool itself calls the biggest cost driver.

Both are now a single select of sizes a person can picture — "a short message",
"a few paragraphs", "a page" — with two escape hatches in the same list:

- **Measure a real example.** Paste a typical message or a reply you would be
  happy with, and the bundled tokenizer counts it exactly. This is the one that
  matters. The tokenizer already ships for the prompt box, so a guess becomes a
  measurement at no cost, and it is one click away rather than behind an
  advanced panel.
- **Enter the number myself**, for anyone who already knows.

The resolved token figure is always shown under the control, so the conversion
is visible rather than hidden, and picking a size never pretends to be more
precise than it is.

`matchSize` is exact rather than nearest-neighbour. A hand-entered 145 is not
"a paragraph", and quietly relabelling it would overwrite a number the user
chose on purpose; an unmatched value keeps the custom input visible instead.
Preset assumptions were nudged onto named sizes so clicking a template never
drops you into a raw number box — a template that lands on "Enter the number
myself" looks unfinished the moment you click it.

Conversations per month keeps its number, because that unit is one people do
think in, but it now shows the daily rate it implies. A monthly figure is hard
to picture and an order-of-magnitude slip is invisible in it; "≈ 330 a day" is
where that error surfaces. The tooltip also names the two numbers it is
actually made of: people who will use it, times how often each.

The template bar now says it fills the scale as well as the prompt. It always
did; nobody could tell.

Verification: lint clean, 104 tests passing (4 new, on the size tables and
preset alignment), build clean.

## 2026-09-18 — D29: Ship the complete static product at tokenecon.nethren.com

Token Economist is deployed as a static Vite application in the same Vercel
Hobby team used by APIFit. The production project is connected to the public
GitHub repository, so the hosted product follows `main`; no runtime secret or
environment variable was added. Vercel runs `npm run check`, which makes lint,
the deterministic test suite, the production build, and the paid-provider
bundle guard one release gate.

The public origin is `https://tokenecon.nethren.com/`. Cloudflare holds one
DNS-only CNAME for `tokenecon`, pointing at the project-specific Vercel target.
Keeping the Cloudflare proxy off matches Vercel's requested configuration and
leaves certificate issuance and static delivery with Vercel. The zone apex,
APIFit record, and every other DNS record were left alone.

Production was verified from commit `e45bce2`: GitHub Actions passed, Vercel
reported the domain configuration valid, HTTPS returned `200` with the
committed security headers, and the canonical and social metadata named the
final origin. A real-browser check at 390 px found no horizontal overflow. The
1.11 MB gzip tokenizer bundle remains a measured performance limit, not a
deployment, privacy, or correctness blocker.

## 2026-09-24 — D30: Ink & cobalt, and open on the answer

An impeccable critique scored the v5 interface 26/40. Nothing blocked the
task, but four problems were major, and none of them was the palette:

- A first visit landed on an empty form, so a recruiter or PM saw no answer
  and no sign of who built it.
- On a 390px phone the estimate began 2,140px down, and choosing a template
  changed nothing visible.
- The quality check tested Claude Haiku 4.5 by default while the
  recommendation was GPT-5 mini, and explained itself four times.
- Choosing a template silently replaced a prompt the user had pasted.

The browser detector also flagged the cream background and roughly 25 blocks
of 9–11.5px text.

Changes:

- **Open on the answer (reverses D21).** The first visit loads the support
  chatbot example, labelled "You're looking at the support chatbot example",
  with one click to start blank. D21 made inputs empty so the tool would not
  appear to price someone else's prompt. The label keeps that honesty, and
  the pre-filled answer is what lets a first-time visitor understand the
  product. Share links still restore exactly what they carry, and show no
  example label.
- **Undo instead of silent replacement.** Loading an example over the user's
  own prompt, applying a lint fix and starting blank each offer Undo in a
  toast. Switching between examples offers nothing, since nothing is lost.
- **The quality check tests the recommended model.** It defaults to the
  recommended model, and a manual choice sticks. Its explanation appears once.
  Sub-steps are named by verb, not numbered inside step 3. It is a
  full-width, three-part section after the estimate instead of a rail entry
  behind a nested scroll area.
- **No nested scroll.** The page scrolls normally. Once the verdict leaves the
  viewport, the answer (model, monthly cost, range, badge) appears in the
  header on wide screens and as a bottom bar on phones.
- **Visual system v6 (DESIGN.md):**
  - A neutral canvas replaces cream, with a cobalt accent for actions and the
    recommended pick.
  - Instrument Sans with tabular figures replaces Geist. Mono is kept only
    for pasted text.
  - A 15px base size, with no text under 12px.
  - Sentence-case headings replace tracked uppercase labels.
  - An unrotated badge replaces the rubber stamp.
  - The monthly figure gets a drawn likely-range band.
- **Colour semantics.** The money split used to be painted green, red and
  amber, which read as good and bad. It now uses validated categorical series
  in a fixed entity order. Switches are cobalt, not green.
- **Theme before paint.** `public/theme.js`, loaded same-origin because the
  CSP forbids inline script, sets `data-theme` before first paint, so dark
  users no longer see a light flash.

The owner's APIFit project was the stated reference for good output, and its
recorded direction was followed: no cream, one deep accent, near-black dark
mode, Instrument Sans (the same OFL file), readable sizes, dividers over
cards, and motion only in response to the user. The example prompt's "Acme"
placeholder became "Plotline".

Verification: 104 tests passing, lint clean, build and bundle guard clean.
Browser checks passed at 1440px and 390px in both themes, with no horizontal
overflow. The browser detector went from 44 findings to 23. The remaining
hits are hidden tooltips (false positives), and the font and single-family
rules, where Instrument Sans is the owner's choice. Contrast was measured for
every text pair.

## 2026-09-25 — D31: The demo path shows the whole product

A second impeccable critique scored the v6 interface 31/40, up from 26. Its
one major finding was that the path a recruiter or PM actually clicks never
showed two of the product's three promises:

- None of the five examples triggered a "Make it cheaper" suggestion.
- The quality check stayed disabled until the visitor typed test inputs.

Changes:

- **The support-chatbot example is a first draft with two realistic
  mistakes.** Its hand-off rule is pasted twice, and it has no reply limit.
  The example notice says so, so the planted mistakes are labelled, not
  passed off as a finished prompt. The other four examples stay clean.
- **Every example carries test inputs and a pass rule** (`FeaturePreset.check`).
  The quality check can be downloaded in one click. A blank start or a
  shared link begins with none.
- **The reply-limit finding is labelled as risk, not savings.** The engine
  already models replies at up to 1.5× the expected length, and the suggested
  cap sits just above that, so applying it does not move the estimate. Showing
  "Save $0–$13/mo" implied it would. The interface now shows "Caps up to
  $13/mo of overrun" in neutral ink. The linter's number, and the test that
  every finding is quantified, are unchanged.
- **Finding copy is written for PMs.** For example, "Static prefix should use
  prompt caching" became "Reuse the fixed part of the prompt (prompt
  caching)". Rule ids, amounts, the "Q&A / FAQ" label and the model name in
  the cheaper-tier title are unchanged, and those are what the tests pin.
  Explanations are shown in full, and findings past the top three open in
  place instead of living only in the Markdown card.
- **One-click assumption fixes (cap, caching) offer Undo,** like prompt fixes.
- **Tablet layout.** Two columns from 960px. The quality check is two-up
  between 760 and 1199px, which ends the truncated model dropdown at 1024px.
- **Dark-mode reading compensation** (line-height and tracking).
- **Polish:**
  - The recommendation reason no longer says "lowest" twice.
  - Shortlist tags are sentence case.
  - "Copy it" became "Copy to clipboard".
  - The toast action color is now a token.
  - The README calls the verification marker a badge.

- **The theme follows the system.** Previously every first visit saved the
  OS scheme, so a visitor who never touched the toggle stayed on whatever
  their OS had that day. Now only a choice made with the toggle is stored,
  under a new key (`token-econ.theme-choice`). The page follows
  `prefers-color-scheme` live until then. The old key, `token-econ.theme`,
  couldn't tell a choice from a default, so it is ignored: every existing
  visitor goes back to following their system once.

Verification: 104 tests passing, lint, build and bundle guard clean. The CLI
detector reports only the overused-font flag, which is pending a font choice.
Checked in the browser at 390, 1024 and 1440px in both themes.

## 2026-09-25 — D32: Hanken Grotesk replaces Instrument Sans

The impeccable detector flagged Instrument Sans as an overused face, and it
was shared with APIFit, which would give two portfolio pieces the same voice.
The owner chose Hanken Grotesk after seeing the real app rendered in it, next
to Public Sans and Schibsted Grotesk, in both themes.

Public Sans was the widest of the three. Schibsted Grotesk's tabular figures
space out commas and decimal points in running text.

Hanken Grotesk is compact and slightly warm, and its figures are tabular by
default, so money columns align without special handling. It is
self-hosted through Fontsource, which keeps it same-origin under the CSP.
The Latin file is 35 KB, against 89 KB for Instrument Sans. The Instrument
Sans file and its preload were removed. The README screenshot and social
image were re-captured.

Verification: the detector reports zero findings. Lint, 104 tests, build and
bundle guard are clean.


## 2026-10-27 — D33: Cloudflare Web Analytics

The owner requested free traffic analytics for the hosted app. Add the
asynchronous Cloudflare beacon and allow only its script and collection
endpoint in the existing CSP. No custom events or form-input collection are
configured. Keep DNS-only Vercel hosting and offline estimation/scoring.
The site identifier is public configuration, not a provider credential.

## 2026-11-18 — D34: The model list is curated, refreshed by a weekly PR

The bundled lineup was a generation behind. Every bundled OpenRouter slug still
resolved, so the live refresh kept prices current, but it could only reprice
models that were already in the registry. OpenRouter also lists GPT-5 and
GPT-5 mini as expiring on 2026-12-11. Letting the browser add models was
rejected. Tier changes the recommendation and the cheaper-tier lint rule, the
calibration band depends on the tokenizer, and the cache minimum isn't in the
public list. The same browser could also show different users different
lineups. So a person picks the models, and a job proposes the numbers.

- The registry moves to `src/core/models.json`. `models.ts` validates it at
  load and attaches calibration by provider, so a typo fails the build. Each
  entry carries its `openrouterSlug`, replacing the hard-coded slug map in
  `livePrices.ts`.
- `src/core/modelSync.ts` (pure) and `scripts/sync-models.ts` (one public GET)
  diff the registry against the list. They write only prices, context, max
  output, `pricesAsOf`, `verifyPricing` and `retiresOn`, and they enforce
  that boundary on their own output. A changed price is marked
  `verifyPricing` because it came from an aggregator. New and vanished models
  go into the report with a suggested entry, and are never added or removed.
  A `candidatesSeenThrough` marker lists each new model once. Unchanged prices
  don't move `pricesAsOf`, so a quiet week opens no PR and the stale flag
  stays honest.
- `.github/workflows/model-sync.yml` runs weekly. It runs `npm run check` and
  opens or updates one PR on `chore/model-sync`. It holds no provider key.
  Its only token is the repository `GITHUB_TOKEN`.
- Retirement: `retiresOn` shows "retires <date>" in the table and on the card.
  The model stays estimable and the recommendation logic is unchanged. A
  retired model moves to `retired` with a `successorId`. A share link naming
  it resolves to the successor and says so. An unknown id falls back to
  `defaultReferenceId` with a note, instead of the old silent switch to the
  literal `claude-sonnet-5`. Quality runs only last for the session, so
  nothing stored needs migrating.
- Copy that said "seven models" now counts the registry.

The browser refresh is still price-only. Estimate, lint and card still take
the registry as input and stay deterministic offline. This entry ships the
mechanism only. The curated set is unchanged until the owner reviews the first
sync PR.

## 2026-11-19 — D35: Current-generation lineup; retiring models leave the advice

The first sync PR (#4) showed the bundled lineup a generation behind and
GPT-5 and GPT-5 mini retiring on 2026-12-11. The owner asked for the lineup to
be updated, retiring models to be kept out of the recommendation, and the
OpenAI tokenizer question to be settled.

- **Lineup**: one model per provider per tier, nine in all. Anthropic: Claude
  Opus 5.5 (frontier), Sonnet 5.5 (workhorse), Haiku 5.5 (economy). OpenAI:
  GPT-6.2 Astra, GPT-6.2 Sol, GPT-6 Luna. Google: Gemini 4 Carbon, Gemini 4
  Hydrogen, Gemini 3.8 Flash. Tiers follow each provider's own positioning
  ("strongest reasoning", "everyday", "most efficient"). Claude Fable 5.2 and
  the other GPT-6 and Gemini 4 rows were left out, to keep one row per tier.
  The default reference is Claude Sonnet 5.5.
- **Prices** come from the providers' own pages on 2026-11-19 (Anthropic's
  model docs, developers.openai.com pricing, aistudio.google.com pricing), so
  no entry is marked `verifyPricing`. Cache-read multipliers now follow
  each model (0.05 on Opus 5.5, Sonnet 5.5, GPT-6.2 and Gemini 4). OpenAI's
  GPT-6 models charge 1.25× for a 30-minute cache write, unlike GPT-5. Long
  prompts cost more on Haiku 5.5 (>100K) and every OpenAI model (>272K);
  each entry's note says so. Gemini 4 Carbon and Gemini 3.8 Flash ship at
  their introductory price with the scheduled rise in the note; the weekly
  sync picks up the rise from the public list.
- **Not verified, carried over**: cache minimums for OpenAI (1024) and Google
  (2048) are not published for these models. Anthropic's are 512.
- **OpenAI tokenizer**: OpenAI has not said which encoding GPT-6 uses, and
  tiktoken has no GPT-6 mapping yet (openai/tiktoken#608). An independent
  benchmark (williamliu-ai/token-count-compare, 2026-10-12 run) measured
  OpenAI's own free input-token count endpoint over 31 fixtures. GPT-6
  Astra, Sol and Luna gave exactly the GPT-5.5 count on every fixture. That
  is strong evidence that the o200k-equivalent band (0.98–1.02) still holds,
  so it is unchanged. GPT-6.1 and 6.2 were not in that run; re-check with
  `eval:live`-style counting before narrowing any claim.
- **Retired**: the seven previous models move to `retired`, each with a
  successor of the same role. Gemini 2.5 Pro and Flash map to Gemini 3.8 Flash,
  matching where Google routes their traffic from 2026-12-01. The share-link
  note now says the model "left this tool's model list" on that date, because
  most were superseded, not shut down.
- **Retiring models**: `recommendable()` in `card.ts` drops any model with a
  `retiresOn`, on any date, from "start here", the step-ups, a verified pick
  and the cheaper-tier lint finding (via `cheapestUsable`). They stay in the
  table and on the card, flagged, and the receipt list now tags them too. When
  a cheaper model is skipped, the reason says so, so "cheapest" never
  contradicts the table. If every usable model is retiring they are used
  rather than nothing.
- **Sync**: a max output above half the context window goes to "needs a
  decision" instead of being applied. The public list reports 943,718 for
  Gemini 4, where Google documents 64K. The list also shows Gemini 3.8 Flash
  10% above Google's price ($0.825 vs $0.75). The sync will keep proposing
  that until a person declines it. It is left visible on purpose, not
  special-cased.
- **Tests** pick models by provider and tier (`tests/models.ts`), so the next
  lineup change does not touch them.

Found while checking, not changed here: the same benchmark measures current
Claude models at about 1.54× the GPT count on its corpus, above the Anthropic
band's 1.30 high (D2). That band needs its own calibration pass.

## 2026-11-19 — D36: Anthropic calibration band moves to 1.30 / 1.55 / 1.85

D2 set the Anthropic band to 1.15 [1.05, 1.30] from mid-2026 guidance that
o200k undercounts Claude by about 15–20% on prose. That predates the
tokenizer Anthropic introduced with Opus 4.7, which every curated Claude
model now uses (Opus 5.5 measured; Sonnet 5.5 and Haiku 5.5 are documented
as the newer, ~30%-more tokenizer). While checking the OpenAI tokenizer for
D35, an independent benchmark showed the band was badly low.

- **Evidence**: williamliu-ai/token-count-compare, 2026-10-12 run. It sends
  31 real-world texts (prose, code in 11 languages, JSON, Markdown, logs,
  diffs, SQL, stack traces, CJK) to Anthropic's free `count_tokens` endpoint.
  This app's own o200k count of the same files matched tiktoken on every one,
  so the ratio is exactly what the band multiplies. With the 7-token message
  wrapper removed (as `tests/live-accuracy.test.ts` does) and the one
  61-token probe left out, Claude Opus 5.5 counts 1.345–1.801x o200k:
  median 1.564, corpus-weighted 1.545. The lowest is CJK and the highest SQL.
  Opus 4.6, on the old tokenizer, was 1.21x, close to the old band. So the
  band was right for its time, and the tokenizer moved.
- **New band**: point 1.55, low 1.30, high 1.85. The range contains every
  measured text with margin. The point is within EVAL.md's ±12% on 27 of 30
  texts. The three outside are CJK (1.35, overestimated by 15%), SQL (1.80)
  and a short PDF-text blob (1.79), both underestimated by about 14%. A
  single multiplier can't fit all of them (the ±12% windows don't overlap),
  so the band, not the point, carries those cases. The ±12% threshold is
  unchanged.
- **Effect**: the band multiplies only the pasted prompt's o200k count. User
  input, tool tokens and replies are entered as tokens and are not scaled.
  So a Claude prompt's token count rises by about 35% (1.55 / 1.15), and the
  monthly cost rises by the prompt's share of it. On the support-chatbot
  example, Claude Sonnet 5.5 goes from $203 to $214 a month and Opus 5.5
  from $406 to $428. Prompt-heavy features move more, and that can change
  which model is "start here". That is intended: the old numbers undercounted.
- **Guard**: `tests/tokenizer.test.ts` pins the measured range and checks
  the band against it offline, so a later edit can't drift away from the
  evidence unnoticed.
- **Not done**: `npm run eval:live` was not run (no authorization or key).
  Its fixtures are short, and on 10–30-token texts ±12% is a token or two,
  so expect noise there. The benchmark has no Sonnet 5.5 or Haiku 5.5 rows.
  If either differs from Opus 5.5, the band is per provider and would need
  per-model calibration, which this registry doesn't support yet. The Google
  band (D2) is still unverified.

## 2026-11-22 — D37: The live check covers every Claude model, on longer texts

The live check from D2 counted on one model (the economy Claude) using the
short tokenizer vectors, where ±12% is a token or two. It could not answer
what D36 left open: do Sonnet 5.5 and Haiku 5.5 share Opus 5.5's ratio?

- **Models**: every `anthropic` entry in the registry, so a lineup change is
  covered without editing the test.
- **Texts**: original prose, code, JSON, CJK and SQL of at least 200 o200k
  tokens (`tests/liveFixtures.ts`, length enforced offline), plus the existing
  bloated prompt. The short vectors still pin the offline tokenizer. They no
  longer go to the live check.
- **Criteria unchanged**: band containment with its existing 2% tolerance,
  and point within ±12%. They are now two tests sharing one request, so a
  wrong band reads differently from a point miss. Both still fail the run.
  A closing table gives the ratio per model and text.
- **Known misses kept**: at the ratios measured for D36, CJK and SQL fail the
  ±12% point check and pass the band. They stay in and are not marked as
  expected failures: removing them would make the eval green by choosing
  its inputs. Finer calibration, or a narrower headline claim in EVAL.md, is
  a decision to take on real results.
- **Not run against Anthropic**: the check was exercised only with stubbed
  replies and networking blocked. It is still unverified against the API.

## 2026-11-22 — D38: First live run: the band holds, the ±12% point claim does not

The owner ran the D37 check against Anthropic's `count_tokens` with their own
key. Opus 5.5, Sonnet 5.5 and Haiku 5.5 returned the same count, to the token,
on every text:

| Text | o200k | Claude (less 7-token wrapper) | Ratio | In band | Point error |
|---|---|---|---|---|---|
| prose | 308 | 446 | 1.448 | yes | +7.2% |
| code | 353 | 611 | 1.731 | yes | -10.3% |
| JSON | 446 | 617 | 1.383 | yes | **+12.2%** |
| CJK | 311 | 489 | 1.572 | yes | -1.2% |
| SQL | 372 | 667 | 1.793 | yes | **-13.5%** |
| bloated prompt | 2,299 | 3,273 | 1.424 | yes | +8.9% |

- **One band per provider holds** for the three curated models. This closes
  the Sonnet 5.5 and Haiku 5.5 gap left open in D36.
- **The band stands**: 18 of 18 inside 1.30-1.85.
- **The point target is missed** on 6 of 18 (JSON and SQL on each model).
  Retuning can't fix it: SQL needs a multiplier of at least 1.578 and JSON at
  most 1.549. The point stays 1.55 and the threshold stays 12%.
- **D37's prediction was half wrong**: it expected CJK and SQL to miss. This
  CJK text (Chinese, Japanese and Korean) is within 1.2%. JSON misses instead.
- **Left to the owner**: narrow EVAL.md's headline to what was measured, or
  calibrate by content type. Until then EVAL.md reports the miss beside it.

## 2026-11-23 — D39: Price as billed, and say what the total leaves out

An audit of the live site before highlighting its live data found four ways
its numbers were wrong. All four are fixed together, since the highlight would
point at them.

- **Long prompts**: Claude Haiku 5.5 bills a request over 100K input tokens at
  $0.50/$2.50, and the OpenAI models bill one over 272K at roughly double. The
  estimator ignored this, so it was up to 5x low on long prompts. Each model
  now carries an optional curated `longContext` rate, and the estimator bills
  turn by turn, charging a whole request at the long rate when its input
  crosses the threshold (exclusive), as providers do. Conversations where only
  later turns cross are priced per turn. Short prompts are priced exactly as
  before.
- **The public list overrode official prices**: the browser check replaced
  every bundled price with OpenRouter's, which lists Gemini 3.8 Flash 10% above
  Google ($0.825 vs $0.75), and it marked the result as verified. Now a
  current official price (90 days old or less, not flagged `verifyPricing`) is
  kept and the list's figure is shown beside it in the table, the price note
  and the card. The list's price is used only where the bundled one is stale
  or unverified, and then flagged "verify". This keeps OpenRouter as a check,
  not an authority. The request and its privacy rule are unchanged.
- **Announced price changes**: Gemini 4 Carbon doubles on 2026-12-01 and
  Gemini 3.8 Flash on 2027-01-01. A curated `scheduledPrice` applies a change
  from its date (`pricesOn`, date injected), so the bundled price is right on
  the day without waiting for a sync, and the list check then agrees with it.
- **Registry notes were never shown**: D35 said each entry's note explained
  intro prices and surcharges, but nothing rendered `notes`. The table and card
  now show a model's upcoming price change, its long-prompt rate and any
  curated note.
- **Thinking**: estimates default to 0 thinking tokens, but every Claude model
  listed thinks by default, and Opus 5.5 cannot turn it off. At 500 tokens a
  turn, four of the five examples cost 1.3–7.6x more. The default stays 0,
  because the amount depends on the task and the tool can't measure it. But
  the field moves out of the advanced panel into Usage, the total says
  "Doesn't include hidden thinking" with a link to it, and the card says so
  in its assumptions.
- **Card wording**: the card said prices were refreshed "at the user's
  request", which has been false since D14 made the check automatic. It now
  says what was checked, against what, and on which date.

Not changed: the weekly sync still proposes the list's Gemini 3.8 Flash price
each week (decline it), and the thinking default is the owner's call if a
non-zero default is wanted.

## 2026-11-23 — D40: Say up front how current the numbers are

The site checks prices on every visit, tests its Claude token ranges against
Anthropic's counter, and keeps a reviewed model lineup. Visitors couldn't see
any of that beyond a grey line under the model list. With D39's fixes in, it
is accurate enough to state plainly.

- **Under the headline**: a status line reading "Prices checked today" (with
  the real check date, or "Using providers' published prices" when the list
  can't be reached), the model count, "Claude token counts tested against
  Anthropic's own counter", and a "How we check" link. It is driven by the
  same price-check state as the note under the model list, so it can't claim
  a check that didn't happen. On a phone the items stack.
- **"How we check"** in How it works covers prices (provider pages, dated,
  checked against OpenRouter, provider wins unless stale, announced changes
  and long-prompt rates), models (a person chooses, a job proposes changes as
  a reviewed pull request) and token counts (Claude measured and re-tested;
  Google not yet).
- **Deliberately not claimed**: "real-time" or "live" pricing, that the list
  is official, the ±12% figure (D38), that Google's ranges are verified, and
  a weekly cadence. The weekly job's first scheduled run on 2026-11-23 never
  started, so its frequency isn't stated until it has run on schedule.
- **Share image**: re-captured from the current page at the same 1600x1375
  size, in the light theme. The old one showed the retired seven-model lineup.

## 2026-11-25 — D41: The weekly sync keeps official prices too

D39 made the site keep a current official price when the public list
disagrees. The weekly sync still wrote the list's price into `models.json`,
so its first scheduled run (PR #11) proposed replacing Gemini 3.8 Flash's
$0.75/$3.75 with the list's $0.825/$4.125, the markup D39 declined. Merging
it would have undone D39.

- **Same rule in both places**: a price checked against the provider within
  `STALE_PRICE_DAYS` (90) and not marked `verifyPricing` is kept, and the
  list's figure goes into the report under "Official price kept". Only a
  stale or unverified price takes the list's, marked `verifyPricing` as
  before. The age rule moved to `src/core/priceAge.ts` so the app and the
  sync script share one definition.
- **Announced prices**: once a `scheduledPrice` date has come, the list is
  compared with that price, and the sync never writes over it, since it is
  curated and the app applies it over the bundled one anyway.
- **Nothing silent**: the report now goes to the run's summary page every
  run, because a reported-only difference opens no PR. A run that would
  change nothing closes any open sync PR from an earlier run.
- PR #11 is closed unmerged.

Correction to D40: the first scheduled run did start, at 18:21 UTC on
2026-11-23, about 12 hours after its 06:17 slot. GitHub delays scheduled
runs. The site still doesn't state a weekly cadence; that can change once a
few more runs have landed on schedule.

## 2026-12-11 — D42: Redesign v7, the answer as a sentence

The owner found v6 too wordy: paragraphs of explanation and little to look
at. They reviewed four mockup directions (`mockups/`, PR #13), picked a
mashup of three, and asked for it to be built and shipped. DESIGN.md v7
describes the system; this entry records the product decisions inside it.

- **The answer is one sentence.** "Your support chatbot costs about $9.95 a
  month on GPT-6 Luna." The feature name and the model are slots you can
  change in place. Explanations moved behind the element they explain
  (popovers, "Why", panels that open), so the page reads at a glance.
- **Any model can be shown in the headline.** Every estimate already exists
  on the page, so picking a model only changes which one is shown. Nothing
  is recalculated or fetched. The recommendation itself doesn't change:
  "Start here" stays on the cheapest model.
- **The cost card and share link follow the pick** (owner's decision).
  `renderCard` takes an optional `picked` estimate. When it differs from the
  recommendation, the card leads with "Chosen model", says it was chosen
  over the recommendation and how much more it costs, and keeps the
  recommendation, its reason and the shortlist beneath. The share link
  stores the picked model in `referenceId`, which already existed, so old
  links keep working. Without a pick the card is unchanged, byte for byte
  (tested).
- **The page nudges back to the recommendation** (owner's decision). While
  another model is shown, a quiet line under the headline says how much
  cheaper the recommendation is and offers "Switch back", and the floating
  island keeps an amber "Not optimal" segment that switches back on tap.
  Neither appears when the recommendation failed its check, since stepping
  up is then the right call. The wording never claims more than the
  evidence: "passed your check" appears only for a current, self-reported
  run on this prompt.
- **The model comparison shows prices only.** One row per model, cheapest
  first, on one linear scale, each bar split by that model's own cost
  parts, with the multiple of the cheapest and the shortlist's "Start
  here", "Balanced" and "Safest" tags. Quality against cost moved inside
  the Quality card, because it needs a check you ran: a scatter of monthly
  cost (log scale) against the share of your check each tested model
  passed. Untested, stale and demo runs sit on a lane below the axis and
  never count as results.
- **Nothing else changed in behaviour.** Estimation, linting, scoring, the
  check pack, the price check, the offline guarantee and the provenance
  rules are untouched. The Quality Lab is the same component inside a panel.
  The usage controls keep every way in that the form had: exact numbers,
  measuring an example, and "not sure yet".

Verification: lint, 141 tests, build and bundle guard pass. Checked in the
browser at 1440px and 390px in light and dark with no horizontal overflow
and no console errors: model picking both ways, the nudge and the island,
the card following the pick, Start blank and Undo, and the Quality Lab with
its dev demo states.
