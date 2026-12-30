const $ = selector => document.querySelector(selector)
const lead = createLead()
const replay = createReplay(lead, createProjectReview(lead))
let last
function element(tag, text, className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}
function metrics() {
  const items = [['median', 'Median delay'], ['p95', 'P95 delay'], ['missed', 'Missed inputs']]
  const { reference, candidate, pairs } = input.evidence
  for (const [key, label] of items) {
    const row = element('div', '', 'metric')
    const values = element('div', label, 'row')
    values.append(element('span', [reference, candidate].map(v =>
      v[key] + (key === 'missed' ? ' / ' + pairs : ' ms')).join('   →   ')))
    row.append(values)
    const maximum = key === 'missed' ? pairs : Math.max(reference.p95, candidate.p95)
    for (const source of [reference, candidate]) {
      const bar = element('i', '')
      bar.style.width = 100 * source[key] / maximum + '%'
      row.append(bar)
    }
    $('#metrics').append(row)
  }
}
async function show(mode) {
  const report = await replay.run(input, createDispatcher(mode))
  last = report
  for (const btn of document.querySelectorAll('[data-mode]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode))
  }
  const { review, timeline, used, pending, next } = report
  const blocked = review.state === 'Blocked'
  $('#stats').textContent = timeline.length + ' calls  /  1 case  /  0 releases'
  $('#verdict').textContent = blocked ? 'Review blocked' : 'On hold'
  $('#verdict').classList.toggle('danger', blocked)
  const explanations = {
    complete: 'Median delay improved by 16 ms, but the slowest inputs took longer. Repeat on a second device.',
    omit: 'Synthesis dropped the device objection. The audit refused to accept a partial decision.',
    skip: 'QA’s finding received no challenge. The review stopped before synthesis.'
  }
  $('#decision').replaceChildren(element('strong', blocked ? 'Audit stopped' : 'Decision'), explanations[mode])
  $('button.synthesis').disabled = mode === 'skip'
  $('.synthesis').classList.toggle('stopped', mode === 'omit')
  $('.review').classList.toggle('stopped', mode === 'skip')
  $('#coverage').textContent = review.trace.filter(d => d.decision).length + ' of ' + review.trace.length + " accounted for"
  $('#limit').textContent = 'Daily budget ' + used + ' / 1   ·   ' +
    (pending ? 'Reserved' : 'Reservation cleared') + '   ·   ' + (next === 'budget' ? 'Daily limit reached' : next)
  $('#records').replaceChildren()
  const roles = { lead: 'Lead', specialist: 'QA', review: 'Reviewer' }
  for (const d of review.trace) {
    const details = element('details', '')
    const line = element('summary', '')
    const action = d.decision?.action ?? 'pending'
    line.append(element('span', roles[d.id.split('-')[0]]), element('div', d.claim, 'finding'), element('b', action, action))
    const evidence = [d.source, d.grade, d.falsifier, d.challenge?.reason, d.decision?.reason].filter(Boolean)
    details.append(line, element('p', evidence.join(' · ')))
    $('#records').append(details)
  }
}
for (const button of document.querySelectorAll('[data-mode]')) {
  button.onclick = () => show(button.dataset.mode)
}
for (const node of document.querySelectorAll('[data-step]')) {
  node.onclick = () => {
    const stage = node.dataset.step
    const packet = last.timeline.find(p => p.stage === stage)
    $('#stage').textContent = node.querySelector('b').textContent
    $('#message').textContent = packet?.finding ?? input.protocol
    $('#evidence').textContent = stage === 'signal' ? last.ticket.reason :
      stage === 'synthesis' ? 'Proposed response · ' + last.review.state : 'Simulated response · ' + packet.role
    $('dialog').showModal()
  }
}
$('#export').onclick = () => {
  const link = element('a', '')
  const file = new Blob([JSON.stringify(currentView === "case" ? last : plan, null, 2)], { type: 'application/json' })
  link.href = URL.createObjectURL(file)
  link.download = currentView + ".json"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
$('#dismiss').onclick = () => $('dialog').close()
$('#question').textContent = input.question
metrics()
await show('complete')

let currentView = 'overview', level = 'event', control = 'open', plan
function chooseView(view) {
  currentView = view
  $('#overview').hidden = view !== 'overview'
  $('#case').hidden = view !== 'case'
  $('#walk').setAttribute('aria-pressed', String(view === 'overview'))
  $('#trace').setAttribute('aria-pressed', String(view === 'case'))
  window.scrollTo(0, 0)
}
function renderPlan() {
  plan = planExample(lead, replay, input, level, control)
  const eligible = plan.ticket.action === 'investigate'
  for (const button of document.querySelectorAll('[data-level],[data-control]')) {
    button.setAttribute('aria-pressed', String(button.dataset.level === level || button.dataset.control === control))
  }
  $('#pathway').replaceChildren()
  for (const [label, value] of [
    ['Trigger', plan.signal], ['Question', plan.question], ['Lead decision', plan.selection],
    ['Delegation', plan.delegation], ['Next step', plan.next]
  ]) {
    const item = element('article', '')
    item.append(element('strong', label), element('p', value))
    $('#pathway').append(item)
  }
  $('#slots').textContent = plan.slots + ' of 1'
  $('#role').textContent = plan.ticket.role ?? 'Unassigned'
  $('#permission').textContent = eligible ? 'Eligible for review' : plan.selection
  $('#permission').classList.toggle('stopped', !eligible)
}
for (const button of document.querySelectorAll('[data-level]')) {
  button.onclick = () => { level = button.dataset.level; renderPlan() }
}
for (const button of document.querySelectorAll('[data-control]')) {
  button.onclick = () => { control = button.dataset.control; renderPlan() }
}
$('#walk').onclick = () => chooseView('overview')
$('#trace').onclick = $('#inspect').onclick = () => chooseView('case')
renderPlan()
chooseView('overview')
