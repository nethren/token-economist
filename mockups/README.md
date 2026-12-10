# Redesign mockups

Static design explorations for the next Token Economist interface. They are not
part of the app: Vite builds only the root `index.html`, so nothing here ships
to the site, and none of it calls a model or the network beyond Google Fonts.

Open them through the dev server (`npm run dev`, then `/mockups/`), or open the
files directly in a browser.

| File | What it is |
| --- | --- |
| `index.html` | Review page: critique of the current UI, every direction in one viewer (desktop and 390px), and the recommendation |
| `d-mashup.html` | **The chosen direction.** A's cards and instruments, B's floating island and money boxes, C's one-sentence answer |
| `a-glance.html` | Direction A, apple-design framework |
| `b-bezel.html` | Direction B, high-end-visual-design framework |
| `c-annotated.html` | Direction C, design-taste-frontend and emil-design-eng |
| `assets/icons.js` | Phosphor icons (MIT), inlined as paths |

## Direction D in short

- The answer is one sentence. The feature name and the model are tappable; picking a
  model rolls the changed values like slot-machine reels and updates every card.
- Picking anything but the recommended model shows a quiet "Switch back" line under
  the headline and a persistent "Not optimal" segment in the island. It stays hidden
  when the recommended model failed its check.
- The model comparison shows deterministic prices only, with "Start here",
  "Balanced" and "Safest" following the app's shortlist rule. Cost against quality
  sits inside the Quality card, because it needs a check you ran.
- The cost card and share link follow the picked model and always name the cheapest.
- Motion: critically damped springs, press feedback on everything pressable, exits
  faster than entrances, no page-load animation, reduced motion respected.

D uses the nine current models and the app's own estimate for the support-chatbot
example as of 10 Dec 2026. A, B and C keep the November lineup as history.

## Before building D

- Record the owner's decision that the cost card and share link follow the picked
  model as a new `DECISIONS.md` entry.
- Decide whether the check pack should test several models in one run, which the
  quality-against-cost chart needs to place more than one model.
- The money split per model in D is derived from the recommended model's token mix
  at each model's rates; the estimator should report it per model instead.
