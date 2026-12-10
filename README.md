# Token Economist

**Estimate what an AI feature will cost before you put a model name in the
PRD.**

Provider pricing pages list a price per million tokens. A PM still has to
translate that number into a six-turn support chat with history, retrieved
documents, retries, caching, and a model reply. The cheapest option also needs
a quality check before it earns a place in the PRD.

With Token Economist, you turn a draft prompt and rough usage numbers into a
one-sentence answer ("your support chatbot costs about $9.95 a month on GPT-6
Luna") and a live comparison across a curated set of OpenAI, Anthropic, and
Google models. You can see
where the money goes, clean up expensive parts of the prompt, and copy the
result into a PRD or ticket. The local Quality Lab lets you test a cheaper
candidate against your own definition of “good enough.”

![Token Economist](docs/screenshot.png)

**[Try Token Economist](https://tokenecon.nethren.com/)** — the hosted app is
the complete product and does not require an account or API key.

## A quick example

Suppose you're scoping a customer support chatbot for 80,000 conversations a
month. Pick the support-bot template, paste the draft system prompt, and set the
expected turns, retrieved context, output length, cache rate, and retries. The
estimate updates with a monthly range for each model and names the cheapest
usable starting point.

The recommendation starts out marked **Quality untested**. If the price looks
good, run a few representative questions through the recommended model with the
quality check. The badge changes only when a model passes the check you chose.
You can show the cost on any other model by tapping its name in the headline;
the page then says how much the recommendation would save and offers to switch
back.

## Good fits

| Use case | Question you can answer |
|---|---|
| **Customer support chatbot** | What will multi-turn conversations cost at your expected volume, including history growth and retries? |
| **RAG knowledge assistant** | How much does retrieved context add, and would prompt caching or a smaller context cut the bill? |
| **Classification or extraction** | Can a fast, low-cost model return the labels or JSON your workflow needs? |
| **Document summarizer** | How do document length, output caps, and batch pricing change the monthly estimate? |
| **Tool-using agent** | What do tool payloads, extra turns, and reasoning tokens add to each task? |

The built-in templates give each scenario a sensible starting shape. Replace
the sample prompt and add your own scale assumptions.

## What comes out of a run

### The estimate

Set conversation volume, turns, prompt caching, tool usage, response length,
retries, and batch work. Every model is compared on the same usage, cheapest
first, per month or per conversation, and the money boxes show how much each
part of the request contributes.

### Prompt fixes with dollar estimates

The prompt review catches duplicated instructions, filler, bloated few-shot
examples, missing output caps, unbounded history, and documents that belong in
retrieval. Each finding shows a token reduction and monthly dollar estimate.
You can apply supported fixes and let the tokenizer measure the result again.

### Cost card for the PRD

Copy a Markdown cost card with the model in the headline, projected spend,
quality status, and assumptions. When that isn't the recommendation, the card
says so and names the cheaper recommended model beside it. Share a browser link when a teammate needs to inspect
the same scenario. The link stores the prompt in its URL fragment, so treat it
like any document that contains product work.

### Optional quality check, run in your own AI tool

Cost is predictable from tokens. Quality has to be observed. Define “good
enough” as valid JSON, a required phrase, a regex match, or a manual judgment,
and Token Economist exports a **check pack**: a Markdown brief holding the
prompt, the samples, the pass condition, and the reply cap.

Run that pack wherever you already pay for a model — Claude, ChatGPT, Cursor,
anything. It replies with one document; paste the whole thing back into one
box. The app reads the replies out of it, scores them locally, and folds the
result into the recommendation and the cost card. One file out, one file back.

No API key ever enters this app, because it never calls a provider. The spend
stays on your own account, in your own tool, and the app previews it first. The
hosted build is the complete product: nothing is disabled in it.

Evidence is labelled as what it is. Runs carry their source, the card states
that quality evidence is self-reported, and a run stops counting the moment you
edit the prompt or the reply cap it was collected against.

## Quick start

```sh
npm install
npm run dev      # the whole app; it never makes a paid model call
npm run eval     # deterministic offline evaluation suite
npm run build    # production build
```

## How the estimate works

The free path runs in the browser. Token Economist uses an offline o200k BPE
count and provider-specific calibration bands. OpenAI counts use the same BPE;
Anthropic and Google counts remain estimates, so the interface shows a range
instead of false precision.

You supply the expected output length because no calculator can count a reply
before the model writes it — but you give it in words, not tokens. Pick a size
you can picture ("a short paragraph"), or paste a reply you would be happy with
and the bundled tokenizer counts it exactly. The token figure it resolves to is
always shown, so the conversion stays visible. The estimator then prices the full request model:
fixed instructions, user input, conversation history, retrieved data, tools,
reasoning tokens, caching, retries, and batch discounts.

Prices come from each provider's own pricing page, including announced price
changes and the higher rate some models charge for long prompts. On load, the
app also requests a public model price list from OpenRouter and checks the
bundled prices against it: where they differ it keeps the provider's price and
shows the list's beside it, and it uses the list's price only for a model whose
bundled price is out of date. The request sends no prompt content. If it fails,
the app says so and uses the bundled prices.

## Architecture

```text
src/core/        deterministic cost, token, lint, share, card, and check-pack logic
src/components/  React interface: headline, cards, Quality Lab
tests/           offline evaluation and boundary tests
DECISIONS.md     append-only product and engineering decision log
```

The model registry lives in `src/core/models.json` (validated by
`src/core/models.ts` and refreshed by a weekly review PR, see
[`documentation/cron.md`](documentation/cron.md)), and the check pack in
`src/core/pack.ts`. There is no server directory, because there is no server.
Start with
[`documentation/architecture.md`](documentation/architecture.md) for the trust
boundaries, permissions, and test map.

## Verification

```sh
npm run lint
npm test
npm run build
```

The default suite makes no paid provider calls. `npm run eval:live` sends test
fixtures to a provider only when you opt in and supply a key.

## Boundaries

Token Economist supports planning before implementation. Runtime model routing,
production billing reconciliation, and global quality leaderboards sit outside
the project. Prices carry a source and date; verify them before you commit a
production budget.

## License

MIT

## Hosted analytics

The hosted site uses free Cloudflare Web Analytics for page traffic and browser
performance metrics. No custom events or form-input collection are configured.
Estimation and Quality Lab scoring remain local and work offline.
