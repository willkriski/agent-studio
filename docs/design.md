# Design notes

## What the host owns

The core is a set of dependency-free factories. The host supplies the project, control revision, daily ledger and evidence. It also supplies two functions, `fresh()` for the latest authorization snapshot and `dispatch(packet)` for one model or fixture response. No packet can select a tool, raise the budget or authorize deployment through this host.

The [sample](../samples/motion.json) is a summary, so it can demonstrate decision policy but cannot prove statistical significance. The fixture responses describe that specific summary. To try a different study, replace the evidence, agent responses and measurement protocol together.

| Boundary | Check | What remains outside it |
| --- | --- | --- |
| Admission | Enabled project, matching revision, daily budget and cooldown | A real scheduler and identity service |
| Execution | Single-use review, current assignment and unique execution receipts | Independent model contexts and receipt authentication |
| Evidence | Host-assigned IDs, allowed grades, sources and falsifiers | Whether a source is truthful |
| Synthesis | One decision per ID, valid merge targets and preserved disagreement | Whether the chosen action is wise |
| Completion | Guardrails and a closed reservation on ordinary and audited blocked paths | Recovery from a worker crash |

The two initial roles run concurrently with `Promise.allSettled`. A third role receives copies of the drafts and can add a new finding. Synthesis gets both drafts and the review. The host derives the accepted and open sets directly from structured records. No text matching is required.

## Production adapter

1. Save the reservation with a transactional compare-and-swap against the current revision. Key each dispatch by ticket, stage and attempt. Prove exclusive ownership again on reads.
2. Give each model a fresh, read-only context. Restrict evidence to the case and validate every reply. Treat evidence as untrusted data. A role prompt alone provides no security boundary.
3. If a call times out after submission, reconcile its receipt before considering a retry. The in-memory host propagates transport errors. A persistent host needs explicit recovery and an audit trail for interrupted reservations.
4. Keep publication in a separate owner-controlled service. “Ready for review” grants no release authority.

## Evaluating the team

Compare the four-call team with four generalist calls under the same token and time limits. Randomize the order of matched cases and blind the evaluator to the route. Score recovery of seeded regressions, unsupported claims, distinct useful discoveries, the fraction lost in synthesis, latency and cost. Include ambiguous cases where the right answer is to request more evidence. Report paired outcomes and disagreements. Passing the fixture tests is evidence about the protocol only.
