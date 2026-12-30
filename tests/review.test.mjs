import test from 'node:test'
import assert from 'node:assert/strict'
import { createLead } from '../src/lead.mjs'
import { createProjectReview } from '../src/project-review.mjs'
import { createReplay } from '../src/replay.mjs'
import { createDispatcher } from '../samples/dispatch.mjs'
import input from '../samples/motion.json' with { type: 'json' }

const lead = createLead()
const review = createProjectReview(lead)
const host = createReplay(lead, review)

function reserved() {
  const { profile, C, L } = host.setup(input)
  const ticket = lead.select(profile, C, L, input.day)
  const plan = review.prepare(profile, C, L, ticket, { trackDiscoveries: true })
  const state = { C, L: plan.ledger, profile, ticket, authorized: true, exclusive: true }
  const run = dispatch => plan.run({ fresh: async () => structuredClone(state),
    evidence: JSON.stringify(input.evidence), dispatch })
  return { state, run }
}

test('new evidence outranks routine work, then cools down', () => {
  const { C, L, profile, ticket } = reserved().state
  assert.equal(ticket.id, 'input')
  assert.equal(lead.select(profile, C, L, input.day).action, 'busy')
  const next = lead.finish(profile, C, L, ticket, 'hold')
  assert.equal(lead.select(profile, C, next, input.day).action, 'budget')
  assert.equal(lead.select(profile, C, next, '2025-03-13').id, 'onboarding')
  next.signals['timing-report'] = '2025-03-13T12:00:00Z'
  assert.equal(lead.select(profile, C, next, '2025-03-13').id, 'input')
})
test('inactive projects, pauses and stale requests stop dispatch', () => {
  const { C, L, profile } = host.setup(input)
  const ticket = lead.select(profile, C, L, input.day)
  assert.equal(lead.select({ ...profile, enabled: false }, C, L, input.day).action, 'blocked')
  assert.equal(lead.select(profile, { ...C, mode: 'paused' }, L, input.day).action, 'pause')
  C.revision++
  assert.throws(() => lead.reserve(profile, C, L, ticket))
})
test('isolated first reads start concurrently and review receives copies', async () => {
  const { run } = reserved()
  const barrier = Promise.withResolvers()
  const starts = []
  const adapter = createDispatcher()
  const out = await run(async packet => {
    starts.push(packet.stage)
    if (starts.length <= 2) {
      assert.equal(packet.drafts, undefined)
      if (starts.length === 2) barrier.resolve()
      await barrier.promise
    } else {
      assert.equal(packet.drafts.length, 2)
      packet.drafts[0].finding = 'edited'
    }
    return adapter(packet)
  })
  assert.deepEqual(starts, ['lead', 'specialist', 'review', 'synthesis'])
  assert.notEqual(out.drafts[0].finding, 'edited')
  await assert.rejects(run(adapter), /already used/)
})
test('a revoked lease stops the next stage', async () => {
  const { state, run } = reserved()
  const stages = []
  await assert.rejects(run(packet => {
    stages.push(packet.stage)
    if (packet.stage === 'specialist') state.exclusive = false
    return createDispatcher()(packet)
  }), /unauthorized/)
  assert.equal(stages.includes('review'), false)
})
test('duplicate receipts cannot count as another execution', async () => {
  await assert.rejects(reserved().run(async p =>
    ({ ...await createDispatcher()(p), execution: 'same' })), /duplicate/)
})
test('matching roles are enforced even if the profile requests a substitution', () => {
  const { profile } = host.setup(input)
  profile.review.routes.input.reviewer = 'owner'
  assert.throws(() => review.compile(profile), /assignment/)
})
test('typical latency improves, tail regression forces a hold and dissent survives', async () => {
  const r = await host.run(input, createDispatcher())
  assert.equal(r.verdict, 'hold')
  assert.deepEqual(r.review.summary.open.map(t => t.id), ['review-1'])
  assert.equal(r.review.summary.included.length, 2)
  assert.deepEqual([r.used, r.pending, r.next], [1, null, 'budget'])
})
for (const [name, cause, calls] of [['omit', 'synthesis', 4], ['skip', 'challenge', 3]]) {
  test(name + ' blocks without publishing partial conclusions', async () => {
    const r = await host.run(input, createDispatcher(name))
    assert.equal(r.review.cause, cause)
    assert.equal(r.review.summary, null)
    assert.equal(r.timeline.length, calls)
    assert.deepEqual([r.pending, r.used, r.next], [null, 1, 'budget'])
  })
}
test('an investigation cannot publish a change', () => {
  const { C, L, profile, ticket } = reserved().state
  assert.throws(() => lead.finish(profile, C, L, ticket, 'release'), /cannot release/)
})
test('an invalid distribution is refused before any work', async () => {
  const copy = structuredClone(input)
  copy.evidence.candidate.p95 = 12
  await assert.rejects(host.run(copy, assert.fail), /Invalid replay/)
})
test('merges must target an included finding and disputes remain visible', () => {
  const item = { claim: 'Check', grade: 'observed', source: 'fixture', falsifier: 'Recheck' }
  const data = { lead: [item], specialist: [item], review: [],
    challenges: ['lead-1', 'specialist-1'].map(id => ({ id, verdict: 'disputed', reason: 'Ambiguous' })),
    decisions: [{ id: 'lead-1', action: 'include', reason: 'Report' },
      { id: 'specialist-1', action: 'merge', into: 'lead-1', reason: 'Same scope' }] }
  assert.equal(review.audit(data).summary.open.length, 2)
  data.decisions[0].action = 'defer'
  assert.equal(review.audit(data).cause, 'synthesis')
})

import { planExample } from '../src/planning.mjs'
test('progression changes the trigger and route without authorizing a release', () => {
  const plans = ['manual', 'delegate', 'event', 'goal'].map(mode => planExample(lead, host, input, mode))
  assert.deepEqual(plans.map(p => p.ticket.role), ['Lead', 'QA', 'QA', 'Product'])
  assert.deepEqual(plans.map(p => p.ticket.origin), ['owner', 'owner', 'discovery', 'discovery'])
  assert.equal(plans[2].ticket.id, 'input')
  assert.equal(plans[3].ticket.id, 'onboarding')
  assert.ok(plans.every(p => !p.publish))
})
test('a pause or a spent budget wins in every autonomy mode', () => {
  for (const mode of ['manual', 'delegate', 'event', 'goal']) {
    assert.equal(planExample(lead, host, input, mode, 'paused').ticket.action, 'pause')
    assert.equal(planExample(lead, host, input, mode, 'spent').ticket.action, 'budget')
  }
})
