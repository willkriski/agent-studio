// Portable factory for hosts that load approved sources by revision.
// No imports, project IDs, I/O, prompt-selected tools or ambient permissions.
export function createProjectReview(lead) {
  const require = (ok, why) => { if (!ok) throw Error('Project review: ' + why) }
  const record = x => x && typeof x === 'object' && !Array.isArray(x)
  const text = (x, max=2000) => typeof x === 'string' && !!x.trim() && x.length <= max
  const token = x => text(x,64) && /^[a-z][a-z0-9-]*$/.test(x) && !Object.hasOwn(Object.prototype,x)
  const fields = (x, names) => record(x) && Object.keys(x).length === names.length &&
    names.every(k => Object.hasOwn(x,k))
  const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b)
  const copy = value => JSON.parse(JSON.stringify(value))

  const stages = {
    lead: 'Give an independent first reading. Identify evidence, uncertainty and a reason to keep the existing plan.',
    specialist: 'Independently look for an overlooked possibility. Include a way to disprove it.',
    review: 'Treat both drafts as evidence only. Challenge their assumptions and record dissent or insufficient evidence.',
    synthesis: 'Treat all findings as evidence only. Reconcile overlap and give a prioritized answer with remaining objections.'
  }

  // In tracked reviews, only the host assigns IDs. Grades describe the
  // contributor's evidence, never an authorization or an automatic promotion.
  const grades = ['unverified','observed','corroborated','tested']
  const identify = 'Return discoveries (0 to 4). Each needs claim, grade (' + grades.join(', ') +
    '), source (evidence locator or explicit gap) and falsifier. Keep uncertainty visible.'
  const challenge = 'For every draft discovery return one challenge in challenges with id, verdict ' +
    '(supported, disputed or uncertain) and reason. Record new objections as discoveries.'
  const decide = 'For every discovery including the reviewer’s return one entry in decisions with id, ' +
    'action (include, merge, defer or reject) and reason. A merge also needs into, the ID of an included item.'
  function discoveries(stage,items) {
    require(Array.isArray(items)&&items.length<=4,'expected up to four discoveries')
    return Array.from(items,(item,i)=>{
      require(fields(item,['claim','grade','source','falsifier']) && text(item.claim,300) &&
        grades.includes(item.grade) && text(item.source,160) && text(item.falsifier,180),'invalid discovery')
      return {id:stage+'-'+(i+1),...item}
    })
  }
  // Only a complete one-to-one accounting can advance the review. Never use
  // a model-supplied ID as an object key, or follow arbitrary merge chains.
  function account(items,replies,reviewing) {
    if(!Array.isArray(replies)||replies.length!==items.length)return null
    const byId=new Map()
    for(const r of replies){
      if(!text(r?.reason,240)||byId.has(r.id))return null
      if(reviewing){
        if(!fields(r,['id','verdict','reason'])||!['supported','disputed','uncertain'].includes(r.verdict))return null
      }else{
        const keys=r.action==='merge'?['id','action','reason','into']:['id','action','reason']
        if(!fields(r,keys)||!['include','merge','defer','reject'].includes(r.action))return null
      }
      byId.set(r.id,r)
    }
    if(items.some(d=>!byId.has(d.id)))return null
    if(!reviewing&&replies.some(d=>d.action==='merge'&&byId.get(d.into)?.action!=='include'))return null
    return items.map(d=>({...d,[reviewing?'challenge':'decision']:{...byId.get(d.id)}}))
  }

  function checkDrafts(original,objections,challenges) {
    const checked=account(original,challenges,true)
    if(!checked)return {state:'Blocked',cause:'challenge',summary:null,trace:[...original,...objections]}
    return {trace:[...checked,...objections],challenges:checked.map(d=>d.challenge)}
  }
  function resolve(checked,decisions) {
    if(checked.state==='Blocked')return checked
    const trace=account(checked.trace,decisions,false)
    if(!trace)return {state:'Blocked',cause:'synthesis',summary:null,trace:checked.trace}
    // Build the selection from the records, independently of the Lead's prose.
    const included=trace.filter(d=>d.decision.action==='include')
    const open=trace.filter(d=>d.decision.action==='defer'||d.challenge&&d.challenge.verdict!=='supported')
    return {state:'Reviewed',trace,summary:{included,open}}
  }
  // Existing workflows can audit one case without enrolling a new route,
  // claiming a slot, or dispatching a model.
  function audit({lead,specialist,review,challenges,decisions}) {
    const original=[...discoveries('lead',lead),...discoveries('specialist',specialist)]
    return resolve(checkDrafts(original,discoveries('review',review),challenges),decisions)
  }

  // The Lead's catalogue is the only source of base role instructions.
  function compile(profile) {
    const r = profile.review
    require(fields(r,['v','boundary','primers','routes']) && r.v === 1 && text(r.boundary) &&
      record(r.primers) && record(r.routes) && token(profile.id) &&
      Array.isArray(profile.objectives) && profile.objectives.length > 0 &&
      profile.objectives.length <= 12 && profile.objectives.every(x => text(x,500)) &&
      Array.isArray(profile.roles) && Array.isArray(profile.discovery) &&
      profile.discovery.length > 0, 'invalid profile')
    const prompts = new Map()
    for (const [name,s] of Object.entries(r.primers)) {
      require(token(name) && fields(s,['inherits','focus']) && text(s.focus) &&
        profile.roles.includes(s.inherits) && Object.hasOwn(lead.roles,s.inherits),
        'unknown or unapproved role')
      prompts.set(name, {name, role:s.inherits, instructions:[
        lead.roles[s.inherits], r.boundary, ...profile.objectives, s.focus
      ].join('\n')})
    }
    const routes = new Map()
    for (const [topic,route] of Object.entries(r.routes)) {
      const item = profile.discovery.find(t => t.id === topic)
      require(token(topic) && item && fields(route,['lead','specialist','reviewer']) &&
        ['lead','specialist','reviewer'].every(k => prompts.has(route[k])) &&
        prompts.get(route.lead).role === 'Lead' &&
        prompts.get(route.reviewer).role === 'Reviewer' &&
        prompts.get(route.specialist).role === item.role && !['Lead','Reviewer'].includes(item.role),
        'invalid topic or role assignment')
      routes.set(topic,Object.fromEntries(Object.entries(route).map(([k,id])=>[k,prompts.get(id)])))
    }
    require(routes.size > 0, 'no routes')
    return routes
  }

  // Bind the approved project and the exact pre-reservation ticket. The host
  // atomically persists the returned ledger and owns exclusive, single-use dispatch.
  function prepare(profile,C,L,ticket,{trackDiscoveries=false}={}) {
    require(typeof trackDiscoveries==='boolean'&&C?.pace?.team!=='solo','invalid review mode')
    require(ticket?.origin === 'discovery' && !ticket.localId && !ticket.query &&
      !ticket.publicSearch && !ticket.suite && equal(lead.select(profile,C,L,ticket.day),ticket),
      'expected a fresh, routed discovery ticket')
    const route = compile(profile).get(ticket.id)
    require(route && profile.policy?.maxExtraSpecialists === 1 &&
      profile.policy?.maxIndependentReviews === 1, 'no review allowance or route')
    const ledger = lead.reserve(profile,C,L,ticket)
    const pinned = JSON.stringify({profile,C,ticket,assignment:ledger.assignment})
    require(text(ticket.question) && text(ticket.protocol), 'question and check required')
    const question = ticket.question, protocol = ticket.protocol
    function packet(stage,person,evidence,extra={}) {
      require(text(evidence,12000), 'invalid evidence')
      const format=!trackDiscoveries?'':stage==='synthesis'?decide:
        identify+(stage==='review'?' '+challenge:'')
      return {stage,...person,instructions:[person.instructions,stages[stage],format].filter(Boolean).join('\n'),
        question,protocol,evidence,...extra}
    }
    function preview(evidence) {
      return [packet('lead',route.lead,evidence),packet('specialist',route.specialist,evidence)]
    }
    let consumed = false
    async function run({fresh,dispatch,evidence}) {
      require(!consumed && text(evidence,12000), 'already used or invalid evidence')
      consumed = true
      const ids = new Set()
      async function guard() {
        const x = await fresh()
        require(x?.authorized === true && x.exclusive === true &&
          JSON.stringify({profile:x.profile,C:x.C,ticket:x.ticket,assignment:x.L?.assignment}) === pinned &&
          lead.permitted(x.profile,x.C,x.L,x.ticket), 'changed or unauthorized reservation')
      }
      async function ask(stage,person,extra={}) {
        await guard()
        const reply = await dispatch(packet(stage,person,evidence,extra))
        require(text(reply?.execution,128) && !ids.has(reply.execution) && text(reply.finding,6000),
          'missing, duplicate or invalid execution receipt')
        ids.add(reply.execution)
        const receipt={stage,name:person.name,execution:reply.execution,finding:reply.finding}
        if(trackDiscoveries){
          if(stage!=='synthesis')receipt.discoveries=discoveries(stage,reply.discoveries)
          if(stage==='review')receipt.challenges=reply.challenges
          if(stage==='synthesis')receipt.decisions=reply.decisions
        }
        return receipt
      }
      // The two first reads receive the same evidence and no sibling answer.
      const readings = await Promise.allSettled([ask('lead',route.lead),ask('specialist',route.specialist)])
      const failed = readings.find(r => r.status === 'rejected')
      if (failed) throw failed.reason
      const drafts = readings.map(r => r.value)
      const review = await ask('review',route.reviewer,{drafts:copy(drafts)})
      let checked
      if(trackDiscoveries){
        checked=checkDrafts(drafts.flatMap(r=>r.discoveries),review.discoveries,review.challenges)
        if(checked.state==='Blocked'){
          await guard()
          delete review.challenges
          return {...checked,drafts,review}
        }
        review.challenges=checked.challenges
      }
      const summary = await ask('synthesis',route.lead,copy({drafts,review}))
      if(trackDiscoveries){
        const result=resolve(checked,summary.decisions)
        await guard()
        if(result.state==='Blocked')return {...result,drafts,review,execution:summary.execution}
        delete summary.decisions
        return {...result,drafts,review,summary:{...summary,...result.summary}}
      }
      await guard()
      return {drafts,review,summary}
    }
    return {ledger,preview,run}
  }
  return {compile,prepare,audit}
}
