// Keep the same host contract in the CLI and in the in-browser replay.
// The injected dispatcher is the only component that speaks for an agent.
export function createReplay(lead, panel) {
  function setup(input) {
    const { project, day, objective, trigger, question, protocol, evidence } = input
    const { pairs, reference, candidate } = evidence
    if (!Number.isSafeInteger(pairs) || pairs < 1 ||
        [reference, candidate].some(row => !row ||
          ![row.median, row.p95].every(n => Number.isFinite(n) && n >= 0) ||
          row.p95 < row.median || !Number.isInteger(row.missed) ||
          row.missed < 0 || row.missed > pairs)) throw Error('Invalid replay summary')

    const profile = {
      id: project, v: 1, enabled: true,
      roles: ['Lead', 'QA', 'Product', 'Reviewer'],
      objectives: [objective],
      policy: { maxExtraSpecialists: 1, maxIndependentReviews: 1 },
      discovery: [
        { id: 'onboarding', role: 'Product', question: 'Can setup take fewer steps?',
          test: 'Count steps in a fresh session.' },
        { id: 'input', role: 'QA', question, test: protocol, signals: ['timing-report'] }
      ],
      review: {
        v: 1, boundary: 'Read-only evidence. No deployments or external actions.',
        primers: {
          owner: { inherits: 'Lead', focus: 'Check the central estimate.' },
          latency: { inherits: 'QA', focus: 'Look for slow outliers and lost gestures.' },
          usability: { inherits: 'Product', focus: 'Look for unnecessary steps.' },
          critic: { inherits: 'Reviewer', focus: 'Challenge the weakest inference.' }
        },
        routes: {
          input: { lead: 'owner', specialist: 'latency', reviewer: 'critic' },
          onboarding: { lead: 'owner', specialist: 'usability', reviewer: 'critic' }
        }
      }
    }
    const C = { project, v: 1, generation: 1, revision: 1, cancelThrough: 0,
      mode: 'active', limit: 1, jobs: [] }
    const L = { project, v: 1, generation: 1, day, used: 0, cursor: 0,
      objectives: [], processed: [], signals: { [trigger]: day + 'T08:00:00Z' } }
    return { profile, C, L }
  }

  // This host owns one in-memory reservation. Production adapters must make
  // reserve/close atomic in a durable store and authenticate worker receipts.
  async function run(input, dispatch) {
    const { profile, C, L } = setup(input)
    const ticket = lead.select(profile, C, L, input.day)
    if (ticket.action !== 'investigate' || ticket.id !== 'input') {
      throw Error('This replay requires a valid timing report')
    }
    const plan = panel.prepare(profile, C, L, ticket, { trackDiscoveries: true })
    const lease = { authorized: true, exclusive: true, profile, C, ticket, L: plan.ledger }
    const timeline = []
    const review = await plan.run({
      fresh: async () => structuredClone(lease),
      evidence: JSON.stringify(input.evidence),
      dispatch: async packet => {
        const response = await dispatch(packet)
        timeline.push({ stage: packet.stage, role: packet.role, finding: response.finding })
        return response
      }
    })
    const { reference, candidate } = input.evidence
    const metrics = Object.keys(reference).map(key => ({
      baseline: reference[key], candidate: candidate[key], direction: 'min'
    }))
    const safety = lead.compare(metrics)
    let verdict = safety
    if (review.state === 'Blocked') verdict = 'blocked'
    else if (safety !== 'hold' && (!review.summary.included.length || review.summary.open.length)) {
      verdict = 'needs evidence'
    }
    const ledger = lead.finish(profile, C, plan.ledger, ticket, verdict, input.day + 'T08:01:00Z')
    return { ticket, review, timeline, safety, verdict, used: ledger.used, pending: ledger.pending,
      next: lead.select(profile, C, ledger, input.day).action }
  }
  return { setup, run }
}
