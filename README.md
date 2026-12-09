# Ghostwire

**Same score. Different minds.** Ghostwire is a short circuits diagnosis for learners aged 13+. Instead of only marking answers right or wrong, it works out which combination of five documented misconceptions about electricity best explains them (or says that none fits), then runs that model as a "ghost circuit" next to real physics so the learner can watch where their picture breaks.

- Live prototype: https://ghostwire-circuits.pages.dev
- Demo video (2:47, text-to-speech narration): https://youtu.be/glBjIWawPo8
- Built for ConstructEd 2026 (themes: Understand and Diagnose, Explain and Explore).

## What it does

1. **Diagnose (5 to 8 questions).** Each question is a bulb-brightness prediction. After every answer Ghostwire updates a Bayesian posterior over 32 possible mental models (24 distinguishable classes) and picks the next circuit with the largest expected information gain. A "What Ghostwire is thinking" panel shows the posterior and why the question was chosen.
2. **Predict, then watch.** Ghostwire picks a new circuit where the learner's model and physics disagree. The learner predicts first, then sees two animated circuits side by side: *their model, running* and *real physics*. Moving dots are charge: in real physics they are evenly spaced and move faster where current is larger; the ghost thins them out where the learner thinks current runs low. Glow is brightness.
3. **Check the new idea.** Two more unseen circuits where your model and physics disagree; the report counts how many you answered like physics and how many like the old idea.
4. **Mind lab (for teachers).** Toggle the five ideas to build any of the 32 minds and run it on any circuit; see how each mind would score on a fixed quiz.

## The 32 minds

Five misconceptions from physics education research, each a switch in one solver:

| Facet | Learner's idea | Source |
|---|---|---|
| CC | The battery is a constant-current source | McDermott & Shaffer 1992; Engelhardt & Beichner 2004 |
| USE | Current is used up by each bulb | Osborne 1983; Shipstone 1984 |
| EQ | Current splits evenly at every junction | Engelhardt & Beichner 2004 (listed with local reasoning) |
| SHORT | A bare wire across a bulb changes nothing | short circuits are a reported difficulty in Engelhardt & Beichner 2004 |
| SEQ | A change only affects bulbs after it (sequential reasoning) | Closset 1983; Shipstone 1984 |

All off = standard physics (ideal battery, identical ohmic bulbs, brightness = I²R). `src/circuit.js` solves a series-parallel tree top-down; each facet changes one rule (total current, loss per bulb, split rule, what the learner "sees", which bulbs a change reaches). A constant-current thinker never shows sequential reasoning (both predict "same" upstream), so those 8 pairs are scored as one class: 24 classes in total.

## Evaluation (simulated learners)

`node scripts/evaluate.mjs 3000 > data/results.json` (about a minute). 3,000 virtual learners per condition, balanced over the 32 models. Exact recovery of the learner's class after 8 questions:

| Learners | Adaptive (Ghostwire) | Best fixed 8 | Textbook-style quiz | 8 random items |
|---|---|---|---|---|
| 5% slips | 96.8% | 91.8% | 56.9% | 49.1% |
| 15% slips | 87.8% [86.6, 88.9] | 75.6% | 45.3% | 40.8% |
| 25% slips | 69.5% | 59.8% | 35.6% | 32.1% |
| 10% slips + 20% context switching | 81.7% | 69.8% | 44.2% | 39.6% |
| 10% slips, learner's "use-up" amount differs (k = 0.15 / 0.5) | 92.1% / 93.1% | 84.5% / 84.2% | 51.2% / 51.7% | 45.5% / 46.0% |
| 15% slips, always says "Sure" / 5% slips, always says "Guessing" | 86.8% / 97.6% | 74.8% / 91.7% | 44.9% / 56.5% | 40.1% / 48.9% |
| 15% slips, skewed class (30% physics, 50% one idea, 15% two, 5% more) | 86.8% | 78.9% | 63.4% | 62.4% |

- *Best fixed 8*: the most informative fixed test the same entropy criterion can build from the bank (chosen once, same for every learner). Most of the gain comes from asking discriminating questions; adapting adds about 12 points.
- *Textbook-style quiz*: my own selection of 8 typical items, not a published instrument; it separates 14 of the 24 classes even without noise. Removing its two items that every model answers alike barely helps (48.6%).
- The app as shipped (stop after 5+ questions once 90% sure, max 8): 85.9% at 6.7 questions on average. Its fit check flags 6.4% of in-model learners and 85.3% of random responders, 84.4% of consistent learners with an unrelated answer key, but only 16.2% of in-model learners who answer a quarter of the circuits by an unmodelled idea.
- Guessing the model from the quiz score alone: 17.1%.
- Intervals cover simulation sampling error only.

**Limits.** Simulated learners come from the same model family the diagnosis assumes, so these numbers are an upper bound for real students. No classroom data yet.

## Run it

```sh
npm test                       # unit tests (solver vs hand-solved circuits, facets, identifiability, Bayes)
sh scripts/build.sh            # static site -> dist/
python3 -m http.server -d dist # open http://localhost:8000
python e2e/smoke.py http://localhost:8000 shots USE   # Playwright walk-through as a "used up" learner
```

No JavaScript dependencies, no bundler (build.sh only copies files), no tracking. The only external request is the Pretendard web font from jsDelivr.

## AI use

Most of the code and text was drafted by an AI coding assistant (Claude Code) under my direction; the tests and the evaluation script are how the claims here are checked. Executable bug models go back to BUGGY (Brown & Burton, Cognitive Science 2, 155, 1978). Misconception sources were checked against the papers' abstracts and published summaries; Closset (1983) is cited through Shipstone (1984). The rules for "even split" and "bare wire changes nothing" are my own formalisations of difficulties those papers report, not rules defined in them.

## License

MIT
