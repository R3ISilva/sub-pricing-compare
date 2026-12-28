# AI Coding Subscription Pricing & Capability Compare

A lightweight, static webapp comparing AI coding subscriptions by **Coding Index** (Artificial Analysis v5.1.1) versus **effective cost per task** and **real $/MTok** (`Fei-Craft/real-api-pricing`).

## Included Plans

| Plan | Monthly Fee | Models Covered |
| --- | --- | --- |
| **Claude Pro** | $20/mo | Claude Opus 5.6, Claude Sonnet 5.6 |
| **Claude Max 5x (9/14+)** | $100/mo | Claude Opus 5.6, Claude Sonnet 5.6 |
| **Claude Team Premium** | $125/mo ($100/mo annual) | Claude Opus 5.6, Claude Sonnet 5.6 |
| **ChatGPT Plus** | $20/mo | GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra |
| **ChatGPT Pro 10x** | $100/mo | GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra |
| **Google AI Pro** | $19.99/mo | Gemini 4 Neon, Gemini Helium |
| **Google AI Ultra 5x** | $99.99/mo *(verified in real-api-pricing)* | Gemini 4 Neon, Gemini Helium |
| **OpenCode Go** | $10/mo | Muse Ember 1.1, DeepSeek V4.1 Flash 1214 |
| **Vercel Token Pass** *(≤$20 preset)* | $5/team/mo | DeepSeek V4.1 Flash 1214 |

## Features

- **Interactive Price × Capability Scatter Chart** with live **Pareto frontier** dashed line.
- **Two X-Axis Modes**:
  - **Cost per task** (`Cheapest = 1×`, log scale) — accounts for each model/effort's actual token usage per task.
  - **Real $/MTok** (log scale) — matches `real-api-pricing`'s effective blended token cost.
- **Presets**: `Up to $20/mo (Friend's Chart)`, `All 8 Plans`, and `All 9 (+ Vercel)`.
- **Monthly Quota Utilization Slider** (`10%–100%`) showing how under-utilizing a flat subscription raises effective $/MTok and $/task.
- **Claude Team Annual Toggle** (`$125/mo` monthly vs. `$100/mo` annual billing).
- **Dynamic Budget / Midrange / Premium Pick Cards** + **Sortable Comparison Table** with `measured` vs. `estimated` badges and full provenance tooltips.

## Methodology & Data Sources

1. **Subscription allowances & real $/MTok**: [`Fei-Craft/real-api-pricing`](https://github.com/Fei-Craft/real-api-pricing) (`data/adopted.csv`, snapshot `2026-12-28`).
2. **Coding Index & API cost per task**: Artificial Analysis v5.1.1 (`scores-aa-round11-2026-12-27.json`), weighted exactly as:
   ```text
   Coding Index = 40% FrontierCode 2.0 + 25% Terminal-Bench 4.1 + 15% TB-Science + 15% AutomationBench + 5% FrontierPhysics
   ```
3. **Effective subscription cost per task**:
   ```text
   Sub $/Task = AA API $/Task × (Real $/MTok ÷ Blended API $/MTok) ÷ Utilization
   ```

## Validation Against the ≤$20/mo Reference Chart

- **Pareto Frontier (Exact Match)**: All 8 frontier points match the reference chart in exact order: `Muse Ember 1.1 (High, Xhigh)` → `Claude Sonnet 5.6 (Low, Medium)` → `Claude Opus 5.6 (Low, High, Xhigh, Max)`.
- **Summary Picks (Match)**: Budget (`Muse Ember 1.1 Xhigh`, ~1.4× usage of Sonnet 5.6 Medium), Midrange (`Claude Sonnet 5.6 Medium`, ~1.23–1.3× usage of Opus 5.6 Low), and Premium (`Claude Opus 5.6 Low`, ~14–15.5× usage of GPT-6.3 Astra Max).
- **Documented Differences**:
  - **ChatGPT Plus × GPT-6.2 Sol**: Appears ~1.78× further left here because `real-api-pricing` updated the ChatGPT Plus Sol pool on `2026-11-09` from `870M` tok/mo (`$171/mo` API value, which matches the reference chart) to `1,516M` tok/mo (`$299/mo`).
  - **Google AI Pro × Gemini 4 Neon / Helium**: Appears ~15–25% further right here because `real-api-pricing`'s Pro measurement (`$352/mo` API value) predates Google's `2026-12-05` pool expansion (which raised Ultra 5x/20x by +6% to +31%), and AA's full Intelligence Index cost-per-task differs slightly from coding-only benchmarks.
  - **Google AI Ultra 5x Price**: Verified as **$99.99/mo** in `real-api-pricing` (Google AI Ultra 20x is `$199.99/mo`).

## Running Locally

Because the app fetches `data.json`, serve the folder over HTTP (rather than opening `index.html` via `file://`):

```bash
cd sub-pricing-compare
python3 -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080).
