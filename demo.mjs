import { createLead } from './src/lead.mjs'
import { createProjectReview } from './src/project-review.mjs'
import { createReplay } from './src/replay.mjs'
import { createDispatcher } from './samples/dispatch.mjs'
import input from './samples/motion.json' with { type: 'json' }

const lead = createLead()
const replay = createReplay(lead, createProjectReview(lead))
const scenario = process.argv[2] ?? 'complete'
const report = await replay.run(input, createDispatcher(scenario))
const { verdict, timeline, review, used, pending, next } = report
console.log(JSON.stringify({ scenario, verdict, calls: timeline.length,
  audit: review.cause ?? review.state, findings: review.trace.map(item => ({
    id: item.id, decision: item.decision?.action ?? null
  })), used, pending, next }, null, 2))
