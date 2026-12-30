# Agent Studio

**A practical architecture for moving from human-led iteration to autonomous agents with visible decisions.**

I started with a familiar workflow. I noticed a problem, asked an AI to investigate, checked its reasoning and decided what to try next. As more steps became automatic, I wanted to open a dashboard and answer three questions. **What started this work? What evidence changed the decision? Why did the agents stop?**

This repository is an architecture case study with a runnable reference implementation. It shows how to delegate work gradually, keep a human in control of releases and inspect what happened when the system disagrees with itself.

[How to set it up](docs/autonomy.md) · [Run the example](#try-it-in-a-minute) · [Engineering trade-offs](docs/design.md) · [Test results](docs/tests.md)

![Interactive operating model showing the event, question, routing decision, assignment, next step and controls.](docs/autonomy.png)

## Who decides what happens next?

| Level | What starts the work | What the Lead can decide | What stays with a person |
| --- | --- | --- | --- |
| Human-led | A question | Give one reading | Each follow-up |
| Delegated | A request for a complete review | Select a specialist and request a challenge | Evaluate the result |
| Event-driven | A verified device report or regression | Prioritize the new evidence within budget | Set event and safety rules |
| Goal-driven | A completion or coverage check | Pick the next eligible question, or stop | Set goals, limits and release authority |

Try **Goal-driven** with an available slot. The planner picks an unexamined usability question. Change the budget to **At limit** and the same question has to wait. These controls change a local planning simulation. The Review console is a separate worked example.

The [setup guide](docs/autonomy.md) covers local evidence collection, a shared coordinator, per-project rules, agent delegation, candidate builds and a visibility dashboard. It marks the boundary between the working example and the proposed deployment architecture.

## A decision that tests the architecture

How do you know a multi-agent review kept the most important objection? Agent Studio assigns each finding an ID and requires a decision for every ID before it accepts the final report.

A game team is trying a new input buffer. Across 120 synthetic replays, median delay falls from 48 to 32 ms. QA catches a regression at the 95th percentile, up from 84 to 116 ms. The system holds the change. Switch to **Drop a finding** to see the audit reject an incomplete summary, even though the summary reaches the same conclusion.

![The review console shows two parallel readings, an independent review, the synthesis, a finding ledger and the latency comparison.](docs/review.png)

## Try it in a minute

Use Node.js 24 or newer. No dependencies, accounts, network calls or model keys are required.

```sh
node --run demo
node demo.mjs omit
node demo.mjs skip
node --run test
node --run build
```

Open `dist/index.html` directly in a browser. Choose **Review console**. Click an agent to see its response, expand a finding to inspect the evidence, or export the full JSON trace. The CLI and browser execute the same JavaScript review engine. The responses are deterministic fixtures so every reviewer can reproduce the same failure.

| Scenario | Calls | Expected result | Reason |
| --- | ---: | --- | --- |
| Complete review | 4 | Hold | Tail latency regressed. Keep the hardware objection open. |
| Drop a finding | 4 | Blocked at synthesis | The hardware objection has no disposition. |
| Skip a challenge | 3 | Blocked at review | The specialist finding was never challenged. |

## Architecture

![Reference design from local inputs to a human-approved release, with a dashboard under every phase.](docs/architecture.svg)

The diagram shows the broader design. This example runs the decision path below.

```mermaid
flowchart LR
  E[Evidence event] --> P[Prioritize eligible questions]
  P --> B{Budget and authority}
  B -->|Granted| R[Reserve one case]
  B -->|Denied| X[Stop]
  R --> L[Lead reading]
  R --> Q[QA reading]
  L --> V[Challenge each claim]
  Q --> V
  V --> S[Account for all findings]
  V -->|Incomplete| H[Block report]
  S -->|Incomplete| H
  S -->|Complete| G[Check metric regressions]
  G --> J[Record outcome and close case]
  H --> J
```

- **Admission.** [The planner](src/lead.mjs) weighs new evidence, previous coverage, cooldowns and project controls. A reservation consumes one daily investigation slot. Calls within the case are a separate count.
- **Independent reads.** [The review engine](src/project-review.mjs) sends identical evidence to the Lead and specialist without either draft. It rechecks the assignment before each stage and rejects repeated execution IDs.
- **Challenge and synthesis.** Every draft claim needs a challenge. Every claim, including the reviewer's own, needs an explicit decision to include, merge, defer or reject it. A merge must point to an included claim. Unresolved objections remain visible.
- **Decision.** [The host](src/replay.mjs) checks each metric independently. A gain in the median cannot compensate for worse tail latency. The engine has no release action.

The useful distinction is between a *hold* and a *block*. A hold is a complete review that found a reason to stop. A block means the review itself failed a check.

[See the blocked review](docs/blocked.png) · [Read the engineering notes](docs/design.md) · [Inspect the test results](docs/tests.md)

## How I used AI during development

I set the goals, review boundaries and failure criteria. I worked with Codex to implement the orchestration and turn observed failure modes into repeatable tests. One design change came from comparing specialist reviews with a single generalist. Extra perspectives sometimes surfaced valuable objections that disappeared in the final answer. I moved the completeness check into code and kept the underlying findings available for inspection.

This example demonstrates traceability. Whether a team produces a better answer than a generalist at equal cost is an empirical question. The [evaluation plan](docs/design.md#evaluating-the-team) describes how I would test it.

## Scope and technology

JavaScript ES modules, Node.js, the built-in test runner, HTML, CSS, SVG and GitHub Actions. This standalone edition contains the routing and review code, an in-memory host and a synthetic motion-analysis case. Live integrations, provider credentials, personal activity and deployment infrastructure are excluded. No AI model runs during the demo.
