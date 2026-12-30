// A planning preview. It never reserves a slot or sends a model request.
export function planExample(lead, replay, input, mode, control = 'open') {
  const modes = ['manual', 'delegate', 'event', 'goal']
  if (!modes.includes(mode) || !['open', 'paused', 'spent'].includes(control)) {
    throw Error('Unknown planning scenario')
  }
  const { C, L, profile } = replay.setup(input)
  if (control === 'paused') C.mode = 'paused'
  if (control === 'spent') L.used = C.limit
  // Hold the project constant while changing how the work arrives.
  if (mode !== 'event') L.signals = {}
  if (mode === 'manual' || mode === 'delegate') {
    C.jobs.push({ id: 'r1', rev: 1, body: input.question, kind: 'Test result', priority: 'High' })
    profile.route = { 'Test result': mode === 'manual' ? 'Lead' : 'QA' }
  }
  if (mode === 'goal') {
    profile.objectives.push('Make the first session easy to start.')
    L.coverage = { input: { day: input.day, at: input.day + 'T08:01:00Z' } }
  }

  const ticket = lead.select(profile, C, L, input.day)
  const admitted = ticket.action === 'investigate'
  const topics = lead.rank(profile, L, input.day)
  const question = ticket.question ?? (mode === 'goal' ? profile.discovery[0].question : input.question)
  const signal = {
    manual: 'A person asks for a first reading.',
    delegate: 'A person asks for one complete review.',
    event: 'A device submits a matched timing report.',
    goal: 'A worker finishes. The Lead checks for gaps in goal coverage.'
  }[mode]
  const roles = {
    manual: 'Lead only. A person requests each follow-up.',
    delegate: 'Lead assigns QA and requests an independent review.',
    event: 'Lead and QA read the evidence separately. A reviewer challenges both.',
    goal: 'Lead assigns Product to measure setup friction, then requests a review.'
  }[mode]
  const stop = ticket.action === 'pause' ? 'Paused by the owner' :
    ticket.action === 'budget' ? 'Daily limit reached' : 'No eligible ticket'
  const next = {
    manual: 'A person chooses whether to investigate the slowest inputs.',
    delegate: 'Return the decision to the requester and wait for another request.',
    event: 'Record the result. Hold the change if tail latency gets worse.',
    goal: 'Recheck eligibility after completion. Stop when no question qualifies or the budget is spent.'
  }[mode]
  return { mode, control, ticket, signal, question, topics, slots: C.limit - L.used,
    selection: admitted ? ticket.reason : stop,
    delegation: admitted ? roles : 'No dispatch. The Lead keeps the evidence available.',
    next: admitted ? next : 'Wait for a permitted check. A new signal cannot override this control.',
    publish: false }
}
