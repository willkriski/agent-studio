// Deterministic responses for the supplied timing report. No provider calls.
export function createDispatcher(scenario = 'complete') {
  const choices = ['complete', 'omit', 'skip']
  if (!choices.includes(scenario)) throw Error('Unknown scenario')
  return async packet => {
    const { reference: a, candidate: b, pairs } = JSON.parse(packet.evidence)
    const receipt = { execution: 'fixture-' + packet.stage }
    const reply = (claim, grade, source, falsifier, extra = {}) => ({
      ...receipt, finding: claim, discoveries: [{ claim, grade, source, falsifier }], ...extra
    })
    switch (packet.stage) {
      case 'lead':
        return reply('Median delay fell from ' + a.median + ' to ' + b.median + ' ms.',
          'observed', 'Matched replay · median', 'Repeat at a different sampling rate.')
      case 'specialist':
        return reply('The slowest inputs got worse. P95 rose from ' + a.p95 + ' to ' + b.p95 + ' ms.',
          'observed', 'Matched replay · p95', 'Check the tail on a second device.')
      case 'review':
        return reply('One device cannot establish the effect across hardware.',
          'unverified', 'Device coverage missing', 'Repeat the same input sequence on other hardware.', {
            challenges: [
              { id: 'lead-1', verdict: 'supported', reason: 'The median agrees across the paired summaries.' },
              { id: 'specialist-1', verdict: 'supported', reason: 'The 95th percentile moved in the opposite direction.' }
            ].slice(0, scenario === 'skip' ? 1 : 2)
          })
      case 'synthesis':
        return { ...receipt, finding: 'Hold the change after ' + pairs + ' paired replays.',
          decisions: [
            { id: 'lead-1', action: 'include', reason: 'Report the gain on typical inputs.' },
            { id: 'specialist-1', action: 'include', reason: 'The tail regression fails the guardrail.' },
            { id: 'review-1', action: 'defer', reason: 'Repeat on a second device before generalizing.' }
          ].slice(0, scenario === 'omit' ? 2 : 3) }
      default:
        throw Error('Unknown stage')
    }
  }
}
