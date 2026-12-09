# Ghostwire

**Same score. Different minds.** Ghostwire is a short circuits diagnosis for learners aged 13+. Instead of marking answers right or wrong, it works out *which mental model of electricity* produced them, then runs that model as a "ghost circuit" next to real physics so the learner can watch where their picture breaks.

- Live prototype: https://ghostwire-circuits.pages.dev
- Built for ConstructEd 2026 (themes: Understand and Diagnose, Explain and Explore).

## What it does

1. **Diagnose (5 to 8 questions).** Each question is a bulb-brightness prediction. After every answer Ghostwire updates a Bayesian posterior over 16 possible mental models and picks the next circuit with the largest expected information gain. A "What Ghostwire is thinking" panel shows the posterior and why the question was chosen.
2. **Predict, then watch.** Ghostwire picks a new circuit where the learner's model and physics disagree. The learner predicts first, then sees two animated circuits side by side: *their model, running* and *real physics*. Moving dots are current (dot density = current), glow is brightness.
3. **Check the new idea.** Two more circuits chosen to test the same idea; the report shows how the probability of that idea changed.
4. **Mind lab (for teachers).** Toggle the four ideas to build any of the 16 minds and run it on any circuit; see how each mind would score on a fixed quiz.

## The 16 minds

Four misconceptions from physics education research, each a switch in one solver:

| Facet | Learner's idea | Source |
|---|---|---|
| CC | The battery is a constant-current source | McDermott & Shaffer 1992; Engelhardt & Beichner 2004 |
| USE | Current is used up by each bulb | Osborne 1983; Shipstone 1984 |
| EQ | Current splits evenly at every junction ("local reasoning") | Engelhardt & Beichner 2004 |
| SHORT | A bare wire across a bulb changes nothing | short circuits are a reported difficulty in Engelhardt & Beichner 2004 |

All off = standard physics (ideal battery, identical ohmic bulbs, brightness = I²R). `src/circuit.js` solves a series-parallel tree top-down; each facet changes one rule (total current, loss per bulb, split rule, what the learner "sees").

## Evaluation (simulated learners)

`node scripts/evaluate.mjs 3000 > data/results.json` (about 10 s). 3,000 virtual learners per condition, balanced over the 16 models. Exact recovery of the full model after 8 questions:

| Learners | Adaptive (Ghostwire) | Fixed 8-item quiz | 8 random items |
|---|---|---|---|
| 5% slips | 97.4% | 57.8% | 56.9% |
| 15% slips | 90.0% [88.9, 91.0] | 48.0% | 45.8% |
| 25% slips | 74.1% | 38.5% | 37.3% |
| 10% slips + 20% context switching | 82.6% | 46.1% | 42.4% |
| 10% slips, learner's "use-up" amount differs (k = 0.15 / 0.5) | 94.2% / 94.7% | 52.9% / 53.3% | 50.4% / 51.6% |

Guessing the model from the 8-item quiz score alone: 21.5%. With no careless answers, the quiz separates only 10 of the 16 models, and three different single misconceptions (USE, EQ, SHORT) each score 7/8.

**Limits.** Simulated learners come from the same model family the diagnosis assumes, so these numbers are an upper bound for real students. No classroom data yet. The fixed quiz is my own selection of typical items, not a published instrument.

## Run it

```sh
npm test                       # 8 unit tests (solver vs hand-solved circuits, facets, identifiability, Bayes)
sh scripts/build.sh            # static site -> dist/
python3 -m http.server -d dist # open http://localhost:8000
python e2e/smoke.py http://localhost:8000 shots USE   # Playwright walk-through as a "used up" learner
```

No dependencies, no build step, no tracking; everything runs in the browser.

## AI use

Most of the code and text was drafted by an AI coding assistant (Claude Code) under my direction; the tests and the evaluation script are how the claims here are checked. Misconception sources were checked against the papers' abstracts and published summaries.

## License

MIT
