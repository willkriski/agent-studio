// Host-neutral admission and routing. No network, timers, project IDs or device access.
export function createLead() {
  const types = ['Idea','Feature','Change','Goal','Test result']
  const priorities = ['High','Normal','Later']
  const integer = x => Number.isSafeInteger(x) && x >= 0
  const nonempty = x => typeof x === 'string' && !!x.trim()
  // A profile opts into capabilities. Only a reservation allows the host to dispatch.
  const roles = {
    Lead:'Turn one goal into a measurable question, a control and a stopping condition.',
    Research:'Find a fresh public primary source. Cite the exact revision or timestamp, separate observation from claims and design one original test.',
    Playtester:'Run approved repeatable scenarios on the current build. Compare a normal case, a stress case, idle input and unseen seeds. Report denominators and failures even on green tests.',
    Graphics:'Inspect matched poses through anticipation, contact and recovery. Separate a motion defect from a camera or lighting artifact.',
    Visual:'Compare matched game-only sequences with names hidden. Judge occlusion, silhouette, contact and stability. Cite frames, a regression and uncertainty. A still cannot prove motion quality.',
    Product:'Identify friction from a project goal, missing capability or repeated error. Propose one reversible interaction, its failure case and an observable acceptance check.',
    Performance:'Identify the bottleneck first. Hold quality fixed. Separate CPU and GPU work, frame pacing, input delay and accuracy. A proxy cannot establish a device speedup.',
    Motion:'Test timing and recovery with regular and irregular samples, occlusion, deliberate gestures and no movement. Never infer player intent.',
    Gameplay:'Compare intended outcomes with observed outcomes in controlled play. Retain successful cases and test unintended effects.',
    QA:'Reproduce a result on a clean build with one counterexample and check affected features.',
    Reviewer:'Try to falsify the claim on an unseen case. Report a hold, insufficient evidence or a private test. Never approve a release.'
  }
  const token = x => typeof x === 'string' && /^[a-z][a-z0-9-]{0,40}$/.test(x) &&
    !Object.hasOwn(Object.prototype,x)
  const date = day => /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0,10) === day
  const stamp = x => Number.isFinite(Date.parse(x)) ? Date.parse(x) : 0
  function configured(p) {
    return Array.isArray(p.roles) && p.roles.every(r => Object.hasOwn(roles,r)) &&
      Array.isArray(p.discovery) && p.discovery.length && new Set(p.discovery.map(t=>t?.id)).size===p.discovery.length &&
      p.discovery.every(t=>t && token(t.id) && nonempty(t.question) && p.roles.includes(t.role) &&
        (t.signals===undefined || (Array.isArray(t.signals)&&t.signals.every(token))))
  }
  // Rank one eligible question at a time. Never let a sticky incident monopolize the queue.
  function rank(profile, ledger, day) {
    if (!configured(profile) || !date(day) || ledger.project!==profile.id) return []
    const topics = profile.discovery
    return topics.map((t,i)=>{
      const prev = ledger.coverage?.[t.id]
      const age = date(prev?.day) ? Math.max(0,(Date.parse(day)-Date.parse(prev.day))/86400000) : null
      const signal = (t.signals||[]).find(s=>stamp(ledger.signals?.[s])>stamp(prev?.at))
      const changed = Boolean(prev?.build && ledger.build && prev.build!==ledger.build)
      const periodic=Number.isSafeInteger(t.reviewDays)&&t.reviewDays>0
      const due=periodic&&age!==null&&age>=t.reviewDays
      // A validated return is a discovery input. Owner decisions, limits and
      // reservations still apply, and local text never selects a search query.
      const local=ledger.localReview
      if(local?.topic===t.id&&profile.dashboard?.localResearch?.topic===t.id&&t.role==='Research'&&
          token(local.id)&&local.id.startsWith(profile.id+'-'))
        return {id:t.id,role:t.role,reason:'Local research received',priority:70,wait:false,order:i,localId:local.id}
      const wait = !signal && age!==null && (periodic? !due : !changed&&age<(t.cooldownDays??7))
      // Periodic research gets a turn before routine work, inside the same budget.
      const priority = (signal ? 40 : 0) + (due?35:(changed ? 8 : 0) + (age===null ? 15 : Math.min(60,age*2)))
      const reason = signal ? 'New evidence · '+signal : changed ? 'Build changed' :
        due?'Scheduled research':age===null ? 'No check recorded' : 'Last checked '+age+' days ago'
      return {id:t.id,role:t.role,reason,priority,wait,order:(i+topics.length-ledger.cursor%topics.length)%topics.length}
    }).filter(t=>!t.wait).sort((a,b)=>b.priority-a.priority||a.order-b.order)
  }
  function gate(profile, control, ledger) {
    if (!profile || !nonempty(profile.id) || profile.v !== 1 || profile.enabled !== true ||
        !control || control.v !== 1 || control.project !== profile.id ||
        !integer(control.generation) || !control.generation || !integer(control.revision) || !control.revision ||
        !integer(control.cancelThrough) || control.cancelThrough > control.revision ||
        ![1,2].includes(control.limit) || !Array.isArray(control.jobs) || control.jobs.length > 25 ||
        !control.jobs.every(j => j && nonempty(j.body) && j.body.length <= 420 &&
          integer(j.rev) && j.rev <= control.revision && j.id === 'r'+j.rev &&
          types.includes(j.kind) && priorities.includes(j.priority)) ||
        new Set(control.jobs.map(j => j.id)).size !== control.jobs.length) return 'blocked'
    if (control.mode === 'stopped') return 'stop'
    if (control.mode === 'paused') return 'pause'
    if (control.mode !== 'active' || !ledger || ledger.v !== 1 || ledger.project !== profile.id ||
        !Array.isArray(ledger.processed) || !Array.isArray(ledger.objectives) ||
        !integer(ledger.cursor) || !integer(ledger.used) || !integer(ledger.generation) ||
        ledger.generation > control.generation ||
        (ledger.coverage!=null && (typeof ledger.coverage!=='object' || Array.isArray(ledger.coverage) ||
          Object.entries(ledger.coverage).some(([key,c])=>!token(key)||!date(c?.day)||!stamp(c.at)))) ||
        (ledger.signals!=null && (typeof ledger.signals!=='object' || Array.isArray(ledger.signals) ||
          Object.entries(ledger.signals).some(([key,v])=>!token(key)||!stamp(v))))) return 'blocked'
    return 'active'
  }
  function decisionJob(C,L,item){
    if(!item||!nonempty(item.id)||!integer(item.rev)||item.rev<=C.cancelThrough||
       item.rev>C.revision||item.closed||L.responded?.includes(item.id)||!item.answer)return null
    const prototype=item.answer.choice==='approve'&&item.type==='feature'&&item.build===L.build
    const result=item.answer.choice==='reply'&&item.type==='play'&&nonempty(item.answer.note)
    if(!prototype&&!result)return null
    return {id:'decision-'+item.id,kind:prototype?'Feature':'Test result',priority:'High',
      body:[item.title,item.detail,item.check,prototype?'Private prototype only':item.answer.note].join(' · ')}
  }
  function select(profile, control, ledger, day, decision=null) {
    const action = gate(profile, control, ledger)
    if (action !== 'active') return { action }
    if (!date(day) || !date(ledger.day) || ledger.day > day || !configured(profile)) return { action:'blocked' }
    if (ledger.pending && ledger.day === day && ledger.generation === control.generation) return {action:'busy'}
    if (ledger.day === day && ledger.used >= control.limit) return { action:'budget' }
    const queue = control.jobs.filter(x => x.rev > control.cancelThrough && !ledger.processed.includes(x.id))
      .sort((a,b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority) || a.rev - b.rev)
    const reply=decisionJob(control,ledger,decision)
    const request = queue[0]?.priority==='High'?queue[0]:reply??queue[0]
    const answered = reply && request===reply
    const pick = rank(profile,ledger,day)[0]
    const job=ledger.followUp
    if(job && (!token(job.id)||!profile.roles.includes(job.role)||!nonempty(job.question)||
        !nonempty(job.protocol)||job.project!==profile.id||!['Test','Review','Research'].includes(job.stage)||
        !profile.discovery.some(x=>x.id===job.topic)))return {action:'blocked'}
    if (!pick && !request && !job) return {action:'quiet'}
    const topic = profile.discovery.find(t=>t.id===pick?.id)
    const ownerFirst = request && ((!topic&&!job) || request.priority === 'High' || ledger.lastOrigin !== 'owner')
    // Local evidence and owner priorities keep their place. Give fresh discovery
    // a turn after two consecutive continuations, even on a very busy board.
    if(job&&!ownerFirst&&!pick?.localId&&(!pick||((ledger.streak||0)<2&&pick.priority<job.priority))){
      return {action:'investigate',project:profile.id,day,id:job.id,role:job.role,stage:job.stage,
        brief:roles[job.role],reason:'Backlog · '+job.stage,protocol:job.protocol,query:null,publicSearch:null,
        suite:job.stage==='Test'?profile.discovery.find(t=>t.id===job.topic)?.suite??null:null,
        origin:'backlog',kind:'Audit',generation:control.generation,revision:control.revision,
        key:[profile.id,control.generation,day,ledger.day===day?ledger.used:0,job.id].join('/'),question:job.question}
    }
    const role = ownerFirst ? profile.route?.[request.kind] : topic.role
    if (!profile.roles.includes(role)) return { action:'blocked' }
    const id = ownerFirst ? request.id : topic.id
    const turn=ledger.coverage?.[id]?.turn
    const round=integer(turn)?turn:0
    const rotate=items=>Array.isArray(items)&&items.length?items[round%items.length]:null
    return { action:'investigate', project:profile.id, day, id, role,
      ...(!ownerFirst&&pick.localId?{localId:pick.localId}:{}),
      brief:roles[role], reason:answered?(reply.kind==='Feature'?'Approval':'Test result'):ownerFirst?'Owner request':pick.reason,
      protocol:ownerFirst?null:topic.test??null, query:ownerFirst?null:rotate(topic.queries)??topic.query??null,
      publicSearch:ownerFirst?null:rotate(topic.publicSearches),
      suite:ownerFirst?null:topic.suite??null,
      origin:answered?'decision':ownerFirst?'owner':'discovery', question:ownerFirst?request.body:topic.question,
      kind:ownerFirst?request.kind:'Audit', generation:control.generation, revision:control.revision,
      key:[profile.id,control.generation,day,ledger.day===day?ledger.used:0,id].join('/') }
  }
  function valid(profile, controls, ledger, ticket, decision=null) {
    if (!ticket || ticket.action !== 'investigate') return false
    const current = select(profile, controls, ledger, ticket.day,decision)
    return current.action === 'investigate' && current.key === ticket.key &&
      current.question === ticket.question && current.role === ticket.role &&
      current.revision === ticket.revision && current.generation === ticket.generation &&
      ['id','origin','kind','brief','protocol','query','publicSearch','suite','project','localId','stage'].every(k=>current[k]===ticket[k])
  }
  function reserve(profile, controls, ledger, ticket, decision=null) {
    if (!valid(profile, controls, ledger, ticket,decision)) throw Error('Request changed or blocked')
    const {localReview,followUp,...durable}=ledger
    return { ...durable, generation:controls.generation, day:ticket.day,
      used:(ledger.day===ticket.day?ledger.used:0)+1, pending:ticket.key,
      assignment:{id:ticket.id,role:ticket.role,origin:ticket.origin,reason:ticket.reason,question:ticket.question,day:ticket.day,
        ...(ticket.localId?{localId:ticket.localId}:{}),
        ...(ticket.origin==='backlog'?{stage:ticket.stage,protocol:ticket.protocol}:{})} }
  }
  function permitted(profile, controls, ledger, ticket, decision=null) {
    if(ticket?.origin==='decision'){
      const reply=decisionJob(controls,ledger,decision)
      if(!reply||ticket.id!==reply.id||ticket.question!==reply.body||ticket.kind!==reply.kind)return false
    }
    return !!ticket && ticket.action==='investigate' && ticket.project===profile.id &&
      gate(profile,controls,ledger)==='active' && controls.generation===ticket.generation &&
      ledger.pending===ticket.key && ledger.generation===ticket.generation &&
      controls.revision===ticket.revision && ledger.used<=controls.limit &&
      ledger.day===ticket.day && ledger.assignment?.id===ticket.id && ledger.assignment?.origin===ticket.origin &&
      ledger.assignment?.role===ticket.role && ledger.assignment?.question===ticket.question &&
      ledger.assignment?.localId===ticket.localId && ledger.assignment?.stage===ticket.stage &&
      (ticket.origin!=='backlog'||ledger.assignment.protocol===ticket.protocol)
  }
  function finish(profile, controls, ledger, ticket, verdict, at=ticket.day+'T23:59:59Z',decision=null) {
    if (!permitted(profile,controls,ledger,ticket,decision)) throw Error('Completion refused')
    if (!['hold','needs evidence','ready for review','tested','blocked'].includes(verdict))
      throw Error('This role cannot release')
    if (!stamp(at)) throw Error('Completion time required')
    const updated = { ...ledger, pending:null, assignment:null, lastOrigin:ticket.origin, lastVerdict:verdict }
    if (ticket.origin==='backlog') updated.streak=(ledger.streak||0)+1
    else if(ledger.streak)updated.streak=0
    // An interrupted investigation costs its reserved slot, but cannot
    // establish coverage, start a cooldown or consume the next source.
    if (ticket.origin==='discovery' && verdict!=='blocked') {
      updated.cursor = (profile.discovery.findIndex(t=>t.id===ticket.id)+1)%profile.discovery.length
      updated.coverage = {...ledger.coverage,[ticket.id]:{day:ticket.day,at,build:ledger.build,verdict}}
      const topic=profile.discovery.find(t=>t.id===ticket.id)
      if(topic?.reviewDays){
        const turn=ledger.coverage?.[ticket.id]?.turn
        updated.coverage[ticket.id].turn=(integer(turn)?turn:0)+1
      }
    }
    else if (ticket.origin==='decision') {
      if(verdict!=='blocked')updated.responded=[...(ledger.responded||[]),decision.id].slice(-24)
    }
    else if (ticket.origin==='owner' && verdict!=='blocked') {
      const retain = new Set(controls.jobs.map(j=>j.id))
      updated.processed = [...new Set([...ledger.processed.filter(id=>retain.has(id)),ticket.id])]
      if (ticket.kind==='Goal' && !updated.objectives.includes(ticket.question))
        updated.objectives = [...ledger.objectives,ticket.question]
    }
    return updated
  }
  // A failed safety metric cannot be offset by a larger gain elsewhere.
  function compare(metrics) {
    if (!Array.isArray(metrics) || !metrics.length) return 'needs evidence'
    let gain = false
    for (const {baseline, candidate, direction} of metrics) {
      if (![baseline,candidate].every(Number.isFinite) || !['min','max'].includes(direction))
        return 'needs evidence'
      const delta = (candidate-baseline)*(direction==='max'?1:-1)
      if (delta < 0) return 'hold'
      if (delta > 0) gain = true
    }
    return gain ? 'ready for review' : 'hold'
  }
  return {roles,gate,rank,select,valid,reserve,permitted,finish,compare}
}
