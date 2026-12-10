# Design — Island (v7)

The current system. Earlier versions are summarized at the bottom as history;
**v7 supersedes them** (DECISIONS.md D42). It was chosen from four mockup
directions, which stay in `mockups/` for reference.

## Principles

- **The answer is a sentence.** "Your support chatbot costs about $9.95 a
  month on GPT-6 Luna." Everything else on the page supports that line.
- **Pictures first, words on request.** Every message is a visual (range
  bar, money boxes, price rows, evidence ring, tags, chips). The full
  explanation sits behind the element it explains: a popover, a "Why", or a
  panel that opens. Summaries are one short sentence with one supporting line.
- **One raised layer per job.** Cards group what belongs together; the
  headline sits on the canvas above them.
- **Colour means one thing.** Cobalt is "this one": the pick, actions,
  selection. Cost parts use a five-step cobalt ramp for the model in focus
  and a matching grey ramp for every other model, so the recommendation is
  the only coloured thing in a comparison. Green, amber and red are state
  only (passed, risk, failed).
- **Honesty made visible.** The range bar starts at $0, the uncapped overrun
  is a hatched tail that a reply limit turns into a wall, demo runs are
  hatched, out-of-date checks are grey and never pass or fail.
- **Motion answers the user.** Nothing animates on load.

## Colour

Tokens live in `src/index.css`: light on `:root`, dark on
`:root[data-theme="dark"]` (set before first paint by `public/theme.js`).

| Token | Light | Dark | Role |
|---|---|---|---|
| `--canvas` / `--surface` / `--fill` | `#f5f5f7` / `#ffffff` / `#f0f1f4` | `#0b0c0f` / `#1a1b20` / `#24262c` | page, cards, tiles and controls |
| `--ink` / `-2` / `-3` | `#1d1d1f` / `#474b57` / `#636877` | `#f2f3f5` / `#bcc1cb` / `#9198a6` | text ramp, every pair at least 4.5:1 on its ground |
| `--accent` | `#2748c9` | `#8fa6ff` | the pick, actions, selection |
| `--a1`…`--a5` | cobalt ramp | cobalt ramp, inverted lightness | cost parts in focus: replies, thinking, history, tools, prompt (fixed per driver, never per rank) |
| `--g1`…`--g5` | grey ramp | grey ramp | the same parts for models not in focus |
| `--good` / `--warn` / `--bad` | `#1d7a45` / `#8a5a00` / `#b42318` | `#6fcf97` / `#e3c07a` / `#f19a90` | state only |

Text on each ramp tone uses its own `--on-a*` colour, chosen for contrast.
Every box and bar segment is labelled, so tone is never the only cue.

## Type

Hanken Grotesk (variable, self-hosted) for every role, numbers in tabular
figures; Geist Mono only for pasted text (the prompt, samples, replies, the
card). Ladder: headline sentence 34–70px (fluid), card summary 22px, body
15px, labels 13px, captions 12px. Display sizes use negative tracking.

## Layout

- **Island**: a floating, translucent pill at the top. It holds the wordmark
  and site links, grows to carry the answer (model, monthly cost, quality)
  once the headline scrolls away, and keeps an amber "Not optimal" segment
  while a non-recommended model is shown.
- **Headline**: full width. Feature name and model are dotted-underline
  slots. Under it: the range bar, then chips (quality, volume, why a range,
  thinking left out), then the "Switch back" line when it applies.
- **Cards on a 12-column grid** (max 1160px, 16px gaps; one column below
  980px): Prompt (5) and Usage (7); Where it goes (4) and Models (8); Make it
  cheaper (12); Quality (12) with the Quality Lab and quality-against-cost
  inside; Share (12); How it works (12).
- Every card: 24px padding (20 on phones), a 32px header row (icon tile,
  label, controls on the right), a 22px summary sentence, a 14px supporting
  line, then the picture.

## Components and motion

- Springs: a critically damped `linear()` spring for movement and panels, a
  light bounce for switches and the reply-limit wall, a strong ease-out for
  feedback. Exits are faster than entrances.
- Slot-machine reels: when the shown model changes, each changed character
  of the price, name and amounts rolls on its own reel, staggered 34ms, up
  for a pricier model and down for a cheaper one.
- Sliding segmented controls; one expand pattern everywhere (height on a
  spring, content fading with it); popovers scale in from their trigger.
- Every pressable thing scales slightly on press. Hovers are gated to
  pointer devices. Reduced motion swaps instead of moving; reduced
  transparency makes the island and popovers solid.
- Z-index scale: island 20, toast 40, popover 50, skip link 60.

---
# History (superseded)

## v6 — Ink & cobalt, open on the answer (2026-09-24 to 2026-12-11)
A neutral canvas, one cobalt accent, Hanken Grotesk, and a two-column page
that opened on a worked example with the estimate as the only raised card.
Replaced (D42) because it explained itself in paragraphs: about 900 words on
first load, 13 paragraphs of 15+ words, the cost 1,800px down on a phone and
the quality check 3,700px down.

## v5 — editorial, light-first (2026-07-25 to 2026-09-24)
Warm paper `#f6f4ef` with a brick-red accent, Geist + Geist Mono for numbers,
a sticky two-pane layout with the inputs in their own scroll area, tracked
uppercase labels, a rotated rubber stamp, and an empty first load. Replaced
because it matched the saturated AI palette (cream + clay), the answer was
2,140px down on a phone, step 3 was hidden in a nested scroll area, and 26
type declarations sat at 9–11px.

## v2–v4 — "the Instrument" (dark, rejected)
Dark green-black desk, mono-everywhere, verdict/cost as skeuomorphic printed
"receipts" with torn edges, an LED readout, a machine/receipt split. Rejected:
read as AI-generated, poor readability, jarring red, dark-only, used <50% of a
monitor.

## v1 — paper ledger
The original IBM Plex light ledger; formalized, then abandoned for v2.
